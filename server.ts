import express from "express";
import path from "path";
import dotenv from "dotenv";
import oracledb from "oracledb";
import { createServer as createViteServer } from "vite";

dotenv.config();

// Configure oracledb format and Thick Mode if libDir is specified in .env
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

if (process.env.ORACLE_CLIENT_LIB_DIR) {
  try {
    oracledb.initOracleClient({ libDir: process.env.ORACLE_CLIENT_LIB_DIR });
    console.log(`[Oracle] Thick Mode initialized with client libDir: ${process.env.ORACLE_CLIENT_LIB_DIR}`);
  } catch (err: any) {
    console.log(`[Oracle] initOracleClient note: ${err.message}`);
  }
} else {
  try {
    oracledb.initOracleClient();
    console.log("[Oracle] Thick Mode initialized with default client directory.");
  } catch (err: any) {
    console.log(`[Oracle] initOracleClient default note: ${err.message}`);
  }
}

// In-memory active connection info
let activeConfig: {
  host: string;
  port: number;
  sid: string;
  username: string;
  password: string;
  connectString: string;
  instanceName?: string;
  serviceName?: string;
  sessionUser?: string;
} | null = null;

// Validation helpers
function validateConnectionInput(host: any, port: any, sid: any, username: any, password: any) {
  if (!host || typeof host !== "string") {
    throw new Error("Host가 입력되지 않았거나 올바르지 않습니다.");
  }
  const cleanHost = host.trim();
  if (!/^([a-zA-Z0-9.-]+)$/.test(cleanHost)) {
    throw new Error("Host에 허용되지 않은 문자가 포함되어 있습니다. (IPv4 또는 hostname만 허용)");
  }

  const portNum = Number(port);
  if (isNaN(portNum) || portNum < 1 || portNum > 65535) {
    throw new Error("Port는 1에서 65535 사이의 숫자여야 합니다.");
  }

  if (!sid || typeof sid !== "string") {
    throw new Error("SID가 입력되지 않았습니다.");
  }
  const cleanSid = sid.trim();
  if (!/^[a-zA-Z0-9_.-]+$/.test(cleanSid)) {
    throw new Error("SID는 영문, 숫자, _, -, . 만 허용됩니다.");
  }

  if (!username || typeof username !== "string") {
    throw new Error("Username이 입력되지 않았습니다.");
  }
  const cleanUsername = username.trim();
  if (!/^[a-zA-Z0-9_#$]+$/.test(cleanUsername)) {
    throw new Error("Username에 허용되지 않은 문자가 포함되어 있습니다.");
  }

  if (password === undefined || password === null) {
    throw new Error("Password가 입력되지 않았습니다.");
  }

  return {
    host: cleanHost,
    port: portNum,
    sid: cleanSid,
    username: cleanUsername,
    password: String(password)
  };
}

function createOracleConnectString(host: string, port: number, sid: string): string {
  return `(DESCRIPTION=
  (ADDRESS=
    (PROTOCOL=TCP)
    (HOST=${host})
    (PORT=${port})
  )
  (CONNECT_DATA=
    (SID=${sid})
  )
)`;
}

function parseOracleError(err: any, host: string, port: number, sid: string) {
  const errmsg = err ? String(err.message || err) : "";

  if (errmsg.includes("ORA-12541") || errmsg.includes("NJS-040") || errmsg.includes("ECONNREFUSED")) {
    return {
      code: "ORA-12541",
      message: `Oracle Listener에 연결할 수 없습니다.\n\n확인사항:\n- IP: ${host}\n- Port: ${port}\n- Oracle Listener 실행 여부\n- Windows Firewall\n- 사내 방화벽\n- VPN 또는 내부망 연결 상태`
    };
  }

  if (errmsg.includes("ORA-12505")) {
    return {
      code: "ORA-12505",
      message: `Oracle Listener가 SID '${sid}'를 인식하지 못했습니다.\n\nSID가 실제 Listener에 등록되어 있는지 확인해 주세요.`
    };
  }

  if (errmsg.includes("ORA-01017")) {
    return {
      code: "ORA-01017",
      message: "Oracle 사용자 ID 또는 Password가 올바르지 않습니다."
    };
  }

  if (errmsg.includes("DPI-1047") || errmsg.includes("NJS-045")) {
    return {
      code: "DPI-1047",
      message: "Oracle Instant Client를 찾을 수 없습니다.\n\n.env의 ORACLE_CLIENT_LIB_DIR 설정을 확인해 주세요."
    };
  }

  const firstLine = errmsg.split("\n")[0] || "알 수 없는 데이터베이스 오류입니다.";
  return {
    code: "ORACLE_ERROR",
    message: `Oracle 연결 오류: ${firstLine}`
  };
}

// Get active connection
async function getOracleConnection() {
  if (!activeConfig) {
    const error: any = new Error("Oracle DB가 연결되어 있지 않습니다. 먼저 Oracle 연결을 수행해 주세요.");
    error.status = 401;
    throw error;
  }
  return await oracledb.getConnection({
    user: activeConfig.username,
    password: activeConfig.password,
    connectString: activeConfig.connectString
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // -------------------------------------------------------------
  // API Routes
  // -------------------------------------------------------------

  // Status check
  app.get("/api/status", (req, res) => {
    if (activeConfig) {
      res.json({
        connected: true,
        info: {
          host: activeConfig.host,
          port: activeConfig.port,
          sid: activeConfig.sid,
          username: activeConfig.username,
          instance: activeConfig.instanceName || activeConfig.sid,
          service: activeConfig.serviceName || "SYS$USERS",
          user: activeConfig.sessionUser || activeConfig.username.toUpperCase()
        }
      });
    } else {
      res.json({
        connected: false,
        info: null
      });
    }
  });

  // Test connection POST /api/connect/test
  app.post("/api/connect/test", async (req, res) => {
    let connection: oracledb.Connection | null = null;
    let validated: any = null;
    try {
      const { host, port, sid, username, password } = req.body;
      validated = validateConnectionInput(host, port, sid, username, password);
      const connectString = createOracleConnectString(validated.host, validated.port, validated.sid);

      connection = await oracledb.getConnection({
        user: validated.username,
        password: validated.password,
        connectString: connectString
      });

      const sql = `
        SELECT
            SYS_CONTEXT('USERENV','DB_NAME') AS DB_NAME,
            SYS_CONTEXT('USERENV','INSTANCE_NAME') AS INSTANCE_NAME,
            SYS_CONTEXT('USERENV','SESSION_USER') AS SESSION_USER,
            SYS_CONTEXT('USERENV','SERVICE_NAME') AS SERVICE_NAME
        FROM DUAL
      `;

      const result = await connection.execute<any>(sql);
      const row = (result.rows && result.rows[0]) ? result.rows[0] : {};

      res.json({
        success: true,
        info: {
          host: validated.host,
          port: validated.port,
          sid: validated.sid,
          instance: row.INSTANCE_NAME || validated.sid,
          user: row.SESSION_USER || validated.username.toUpperCase(),
          service: row.SERVICE_NAME || "SYS$USERS",
          connection: "Connected"
        }
      });
    } catch (err: any) {
      const parsed = parseOracleError(
        err,
        validated?.host || req.body?.host || "61.43.149.14",
        validated?.port || req.body?.port || 1521,
        validated?.sid || req.body?.sid || "HIMOTEST"
      );
      res.status(400).json({
        success: false,
        error: parsed.message,
        code: parsed.code
      });
    } finally {
      if (connection) {
        try {
          await connection.close();
        } catch (e) {
          // ignore
        }
      }
    }
  });

  // Real Connect POST /api/connect
  app.post("/api/connect", async (req, res) => {
    let connection: oracledb.Connection | null = null;
    let validated: any = null;
    try {
      const { host, port, sid, username, password } = req.body;
      validated = validateConnectionInput(host, port, sid, username, password);
      const connectString = createOracleConnectString(validated.host, validated.port, validated.sid);

      connection = await oracledb.getConnection({
        user: validated.username,
        password: validated.password,
        connectString: connectString
      });

      const sql = `
        SELECT
            SYS_CONTEXT('USERENV','DB_NAME') AS DB_NAME,
            SYS_CONTEXT('USERENV','INSTANCE_NAME') AS INSTANCE_NAME,
            SYS_CONTEXT('USERENV','SESSION_USER') AS SESSION_USER,
            SYS_CONTEXT('USERENV','SERVICE_NAME') AS SERVICE_NAME
        FROM DUAL
      `;

      const result = await connection.execute<any>(sql);
      const row = (result.rows && result.rows[0]) ? result.rows[0] : {};

      activeConfig = {
        host: validated.host,
        port: validated.port,
        sid: validated.sid,
        username: validated.username,
        password: validated.password,
        connectString: connectString,
        instanceName: row.INSTANCE_NAME || validated.sid,
        serviceName: row.SERVICE_NAME || "SYS$USERS",
        sessionUser: row.SESSION_USER || validated.username.toUpperCase()
      };

      res.json({
        success: true,
        message: "Oracle 데이터베이스에 성공적으로 연결되었습니다.",
        info: {
          host: activeConfig.host,
          port: activeConfig.port,
          sid: activeConfig.sid,
          username: activeConfig.username,
          instance: activeConfig.instanceName,
          service: activeConfig.serviceName,
          user: activeConfig.sessionUser,
          connection: "Connected"
        }
      });
    } catch (err: any) {
      activeConfig = null;
      const parsed = parseOracleError(
        err,
        validated?.host || req.body?.host || "61.43.149.14",
        validated?.port || req.body?.port || 1521,
        validated?.sid || req.body?.sid || "HIMOTEST"
      );
      res.status(400).json({
        success: false,
        error: parsed.message,
        code: parsed.code
      });
    } finally {
      if (connection) {
        try {
          await connection.close();
        } catch (e) {
          // ignore
        }
      }
    }
  });

  // Disconnect POST /api/disconnect
  app.post("/api/disconnect", (req, res) => {
    activeConfig = null;
    res.json({
      success: true,
      message: "Oracle DB 연결이 성공적으로 해제되었습니다."
    });
  });

  // -------------------------------------------------------------
  // EMP CRUD
  // -------------------------------------------------------------
  app.get("/api/emp", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const search = req.query.search ? String(req.query.search).trim() : "";
      
      let sql = `
        SELECT
          EMPNO,
          ENAME,
          JOB,
          MGR,
          TO_CHAR(HIREDATE, 'YYYY-MM-DD') AS HIREDATE,
          SAL,
          COMM,
          DEPTNO
        FROM EMP
      `;

      const binds: any = {};
      if (search) {
        sql += ` WHERE UPPER(ENAME) LIKE '%' || UPPER(:search) || '%' OR UPPER(JOB) LIKE '%' || UPPER(:search) || '%' OR TO_CHAR(EMPNO) LIKE '%' || :search || '%'`;
        binds.search = search;
      }
      sql += ` ORDER BY EMPNO ASC`;

      const result = await conn.execute(sql, binds);
      res.json({ success: true, data: result.rows || [] });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err.message || "EMP 조회 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.post("/api/emp", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const { empno, ename, job, mgr, hiredate, sal, comm, deptno } = req.body;

      if (!empno) {
        return res.status(400).json({ success: false, error: "EMPNO는 필수 항목입니다." });
      }

      const sql = `
        INSERT INTO EMP (EMPNO, ENAME, JOB, MGR, HIREDATE, SAL, COMM, DEPTNO)
        VALUES (:empno, :ename, :job, :mgr, CASE WHEN :hiredate IS NOT NULL THEN TO_DATE(:hiredate, 'YYYY-MM-DD') ELSE NULL END, :sal, :comm, :deptno)
      `;

      const binds = {
        empno: Number(empno),
        ename: ename ? String(ename).trim() : null,
        job: job ? String(job).trim() : null,
        mgr: mgr ? Number(mgr) : null,
        hiredate: hiredate ? String(hiredate).trim() : null,
        sal: sal !== undefined && sal !== "" ? Number(sal) : null,
        comm: comm !== undefined && comm !== "" ? Number(comm) : null,
        deptno: deptno ? Number(deptno) : null
      };

      await conn.execute(sql, binds, { autoCommit: true });
      res.json({ success: true, message: "사원 정보가 등록되었습니다." });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "EMP 등록 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.put("/api/emp/:empno", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const targetEmpno = Number(req.params.empno);
      const { ename, job, mgr, hiredate, sal, comm, deptno } = req.body;

      const sql = `
        UPDATE EMP SET
          ENAME = :ename,
          JOB = :job,
          MGR = :mgr,
          HIREDATE = CASE WHEN :hiredate IS NOT NULL THEN TO_DATE(:hiredate, 'YYYY-MM-DD') ELSE NULL END,
          SAL = :sal,
          COMM = :comm,
          DEPTNO = :deptno
        WHERE EMPNO = :empno
      `;

      const binds = {
        empno: targetEmpno,
        ename: ename ? String(ename).trim() : null,
        job: job ? String(job).trim() : null,
        mgr: mgr ? Number(mgr) : null,
        hiredate: hiredate ? String(hiredate).trim() : null,
        sal: sal !== undefined && sal !== "" ? Number(sal) : null,
        comm: comm !== undefined && comm !== "" ? Number(comm) : null,
        deptno: deptno ? Number(deptno) : null
      };

      const result = await conn.execute(sql, binds, { autoCommit: true });
      res.json({ success: true, message: "사원 정보가 수정되었습니다.", rowsAffected: result.rowsAffected });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "EMP 수정 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.delete("/api/emp/:empno", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const targetEmpno = Number(req.params.empno);

      const sql = `DELETE FROM EMP WHERE EMPNO = :empno`;
      const result = await conn.execute(sql, { empno: targetEmpno }, { autoCommit: true });

      res.json({ success: true, message: "사원 정보가 삭제되었습니다.", rowsAffected: result.rowsAffected });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "EMP 삭제 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  // -------------------------------------------------------------
  // DEPT CRUD
  // -------------------------------------------------------------
  app.get("/api/dept", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const search = req.query.search ? String(req.query.search).trim() : "";

      let sql = `SELECT DEPTNO, DNAME, LOC FROM DEPT`;
      const binds: any = {};
      if (search) {
        sql += ` WHERE UPPER(DNAME) LIKE '%' || UPPER(:search) || '%' OR UPPER(LOC) LIKE '%' || UPPER(:search) || '%' OR TO_CHAR(DEPTNO) LIKE '%' || :search || '%'`;
        binds.search = search;
      }
      sql += ` ORDER BY DEPTNO ASC`;

      const result = await conn.execute(sql, binds);
      res.json({ success: true, data: result.rows || [] });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err.message || "DEPT 조회 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.post("/api/dept", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const { deptno, dname, loc } = req.body;

      if (!deptno) {
        return res.status(400).json({ success: false, error: "DEPTNO는 필수 항목입니다." });
      }

      const sql = `INSERT INTO DEPT (DEPTNO, DNAME, LOC) VALUES (:deptno, :dname, :loc)`;
      const binds = {
        deptno: Number(deptno),
        dname: dname ? String(dname).trim() : null,
        loc: loc ? String(loc).trim() : null
      };

      await conn.execute(sql, binds, { autoCommit: true });
      res.json({ success: true, message: "부서 정보가 등록되었습니다." });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "DEPT 등록 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.put("/api/dept/:deptno", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const targetDeptno = Number(req.params.deptno);
      const { dname, loc } = req.body;

      const sql = `UPDATE DEPT SET DNAME = :dname, LOC = :loc WHERE DEPTNO = :deptno`;
      const binds = {
        deptno: targetDeptno,
        dname: dname ? String(dname).trim() : null,
        loc: loc ? String(loc).trim() : null
      };

      const result = await conn.execute(sql, binds, { autoCommit: true });
      res.json({ success: true, message: "부서 정보가 수정되었습니다.", rowsAffected: result.rowsAffected });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "DEPT 수정 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.delete("/api/dept/:deptno", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const targetDeptno = Number(req.params.deptno);

      const sql = `DELETE FROM DEPT WHERE DEPTNO = :deptno`;
      const result = await conn.execute(sql, { deptno: targetDeptno }, { autoCommit: true });

      res.json({ success: true, message: "부서 정보가 삭제되었습니다.", rowsAffected: result.rowsAffected });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "DEPT 삭제 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  // -------------------------------------------------------------
  // BONUS CRUD (Uses ROWIDTOCHAR internally)
  // -------------------------------------------------------------
  app.get("/api/bonus", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const search = req.query.search ? String(req.query.search).trim() : "";

      let sql = `
        SELECT
            ROWIDTOCHAR(ROWID) AS "_ROWID",
            ENAME,
            JOB,
            SAL,
            COMM
        FROM BONUS
      `;
      const binds: any = {};
      if (search) {
        sql += ` WHERE UPPER(ENAME) LIKE '%' || UPPER(:search) || '%' OR UPPER(JOB) LIKE '%' || UPPER(:search) || '%'`;
        binds.search = search;
      }

      const result = await conn.execute(sql, binds);
      res.json({ success: true, data: result.rows || [] });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err.message || "BONUS 조회 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.post("/api/bonus", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const { ename, job, sal, comm } = req.body;

      const sql = `INSERT INTO BONUS (ENAME, JOB, SAL, COMM) VALUES (:ename, :job, :sal, :comm)`;
      const binds = {
        ename: ename ? String(ename).trim() : null,
        job: job ? String(job).trim() : null,
        sal: sal !== undefined && sal !== "" ? Number(sal) : null,
        comm: comm !== undefined && comm !== "" ? Number(comm) : null
      };

      await conn.execute(sql, binds, { autoCommit: true });
      res.json({ success: true, message: "보너스 내역이 등록되었습니다." });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "BONUS 등록 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.put("/api/bonus", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const { _ROWID, ename, job, sal, comm } = req.body;

      if (!_ROWID) {
        return res.status(400).json({ success: false, error: "_ROWID 식별자가 필요합니다." });
      }

      const sql = `
        UPDATE BONUS SET
          ENAME = :ename,
          JOB = :job,
          SAL = :sal,
          COMM = :comm
        WHERE ROWID = CHARTOROWID(:rowid)
      `;

      const binds = {
        rowid: String(_ROWID).trim(),
        ename: ename ? String(ename).trim() : null,
        job: job ? String(job).trim() : null,
        sal: sal !== undefined && sal !== "" ? Number(sal) : null,
        comm: comm !== undefined && comm !== "" ? Number(comm) : null
      };

      const result = await conn.execute(sql, binds, { autoCommit: true });
      res.json({ success: true, message: "보너스 내역이 수정되었습니다.", rowsAffected: result.rowsAffected });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "BONUS 수정 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  app.delete("/api/bonus", async (req, res) => {
    let conn: oracledb.Connection | null = null;
    try {
      conn = await getOracleConnection();
      const { _ROWID } = req.body;

      if (!_ROWID) {
        return res.status(400).json({ success: false, error: "_ROWID 식별자가 필요합니다." });
      }

      const sql = `DELETE FROM BONUS WHERE ROWID = CHARTOROWID(:rowid)`;
      const result = await conn.execute(sql, { rowid: String(_ROWID).trim() }, { autoCommit: true });

      res.json({ success: true, message: "보너스 내역이 삭제되었습니다.", rowsAffected: result.rowsAffected });
    } catch (err: any) {
      if (conn) try { await conn.rollback(); } catch (e) {}
      res.status(400).json({ success: false, error: err.message || "BONUS 삭제 실패" });
    } finally {
      if (conn) try { await conn.close(); } catch (e) {}
    }
  });

  // -------------------------------------------------------------
  // Serve static public folder or Vite dev middleware
  // -------------------------------------------------------------
  app.use(express.static(path.join(process.cwd(), "public")));

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

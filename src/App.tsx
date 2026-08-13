import React, { useState, useEffect } from 'react';
import { Database, Server, CheckCircle2, AlertCircle, RefreshCw, Plus, Edit2, Trash2, Search, LogOut, Layers, Award, Users } from 'lucide-react';

interface ConnectionInfo {
  host: string;
  port: number;
  sid: string;
  username: string;
  instance?: string;
  service?: string;
  user?: string;
  connection?: string;
}

export default function App() {
  const [host, setHost] = useState('61.43.149.14');
  const [port, setPort] = useState(1521);
  const [sid, setSid] = useState('HIMOTEST');
  const [username, setUsername] = useState('scott');
  const [password, setPassword] = useState('');

  const [testResult, setTestResult] = useState<{ success: boolean; text: string } | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const [isConnected, setIsConnected] = useState(false);
  const [activeInfo, setActiveInfo] = useState<ConnectionInfo | null>(null);

  const [currentTab, setCurrentTab] = useState<'EMP' | 'DEPT' | 'BONUS'>('EMP');
  const [tableData, setTableData] = useState<any[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<any | null>(null);
  const [modalForm, setModalForm] = useState<any>({});
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    checkStatus();
  }, []);

  useEffect(() => {
    if (isConnected) {
      fetchData();
    }
  }, [isConnected, currentTab]);

  const checkStatus = async () => {
    try {
      const res = await fetch('/api/status');
      const data = await res.json();
      if (data.connected && data.info) {
        setIsConnected(true);
        setActiveInfo(data.info);
      } else {
        setIsConnected(false);
        setActiveInfo(null);
      }
    } catch (e) {
      setIsConnected(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult({ success: true, text: 'Oracle 연결 확인 중...' });

    try {
      const res = await fetch('/api/connect/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host, port, sid, username, password })
      });
      const data = await res.json();

      if (data.success && data.info) {
        setTestResult({
          success: true,
          text: `Oracle 연결 성공\n\nHost          : ${data.info.host}\nPort          : ${data.info.port}\nSID           : ${data.info.sid}\nInstance      : ${data.info.instance}\nUser          : ${data.info.user}\nService       : ${data.info.service}\nConnection    : Connected`
        });
      } else {
        setTestResult({
          success: false,
          text: data.error || '연결 테스트에 실패하였습니다.'
        });
      }
    } catch (err) {
      setTestResult({
        success: false,
        text: '서버 통신 중 오류가 발생하였습니다.'
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    setTestResult({ success: true, text: 'Oracle Database 접속 시도 중...' });

    try {
      const res = await fetch('/api/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host, port, sid, username, password })
      });
      const data = await res.json();

      if (data.success && data.info) {
        setIsConnected(true);
        setActiveInfo(data.info);
        setTestResult(null);
      } else {
        setTestResult({
          success: false,
          text: data.error || '연결에 실패하였습니다.'
        });
      }
    } catch (err) {
      setTestResult({
        success: false,
        text: '서버 통신 오류가 발생했습니다.'
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await fetch('/api/disconnect', { method: 'POST' });
    } catch (e) {}
    setIsConnected(false);
    setActiveInfo(null);
    setTestResult(null);
  };

  const fetchData = async () => {
    setIsLoadingData(true);
    try {
      const query = encodeURIComponent(searchTerm.trim());
      const res = await fetch(`/api/${currentTab.toLowerCase()}?search=${query}`);
      const json = await res.json();

      if (json.success) {
        setTableData(json.data || []);
      } else {
        if (res.status === 401) {
          alert(json.error || 'Oracle DB 연결이 해제되었습니다.');
          setIsConnected(false);
          setActiveInfo(null);
          return;
        }
        alert('데이터 조회 실패: ' + json.error);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingData(false);
    }
  };

  const openCreateModal = () => {
    setEditingRow(null);
    setModalError('');

    if (currentTab === 'EMP') {
      setModalForm({ empno: '', ename: '', job: '', mgr: '', hiredate: '', sal: '', comm: '', deptno: '' });
    } else if (currentTab === 'DEPT') {
      setModalForm({ deptno: '', dname: '', loc: '' });
    } else if (currentTab === 'BONUS') {
      setModalForm({ ename: '', job: '', sal: '', comm: '' });
    }
    setIsModalOpen(true);
  };

  const openEditModal = (row: any) => {
    setEditingRow(row);
    setModalError('');

    if (currentTab === 'EMP') {
      setModalForm({
        empno: row.EMPNO,
        ename: row.ENAME || '',
        job: row.JOB || '',
        mgr: row.MGR || '',
        hiredate: row.HIREDATE || '',
        sal: row.SAL !== null && row.SAL !== undefined ? row.SAL : '',
        comm: row.COMM !== null && row.COMM !== undefined ? row.COMM : '',
        deptno: row.DEPTNO || ''
      });
    } else if (currentTab === 'DEPT') {
      setModalForm({
        deptno: row.DEPTNO,
        dname: row.DNAME || '',
        loc: row.LOC || ''
      });
    } else if (currentTab === 'BONUS') {
      setModalForm({
        _ROWID: row._ROWID,
        ename: row.ENAME || '',
        job: row.JOB || '',
        sal: row.SAL !== null && row.SAL !== undefined ? row.SAL : '',
        comm: row.COMM !== null && row.COMM !== undefined ? row.COMM : ''
      });
    }
    setIsModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');

    let url = `/api/${currentTab.toLowerCase()}`;
    let method = editingRow ? 'PUT' : 'POST';

    if (currentTab === 'EMP' && editingRow) {
      url += `/${editingRow.EMPNO}`;
    } else if (currentTab === 'DEPT' && editingRow) {
      url += `/${editingRow.DEPTNO}`;
    }

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(modalForm)
      });
      const json = await res.json();

      if (json.success) {
        setIsModalOpen(false);
        fetchData();
      } else {
        setModalError(json.error || '저장에 실패했습니다.');
      }
    } catch (err) {
      setModalError('서버 통신 중 오류가 발생했습니다.');
    }
  };

  const handleDelete = async (idOrRowid: any) => {
    const isBonus = currentTab === 'BONUS';
    const confirmMsg = isBonus ? '해당 보너스 항목을 삭제하시겠습니까?' : `항목(${idOrRowid})을 삭제하시겠습니까?`;
    if (!confirm(confirmMsg)) return;

    try {
      let url = `/api/${currentTab.toLowerCase()}`;
      let method = 'DELETE';
      let options: RequestInit = { method };

      if (isBonus) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify({ _ROWID: idOrRowid });
      } else {
        url += `/${idOrRowid}`;
      }

      const res = await fetch(url, options);
      const json = await res.json();

      if (json.success) {
        fetchData();
      } else {
        alert('삭제 실패: ' + json.error);
      }
    } catch (err) {
      alert('삭제 중 오류가 발생했습니다.');
    }
  };

  return (
    <div className="flex flex-col h-screen w-full bg-[#F8F9FA] text-[#212529] font-sans overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 bg-white border-b border-[#DEE2E6] shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#C74634] rounded flex items-center justify-center text-white font-bold text-lg shadow-xs">
            O
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-800 flex items-center">
            Oracle DB Manager <span className="text-xs font-normal text-slate-400 ml-2">v11.2.0.4</span>
          </h1>
        </div>

        {/* Connection Status Badge */}
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end">
            {isConnected ? (
              <>
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-600">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  Connected
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  {activeInfo?.instance || 'HIMOTEST'} / {activeInfo?.user || 'SCOTT'}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-xs font-medium text-rose-600">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                  Disconnected
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  Offline
                </div>
              </>
            )}
          </div>
          {isConnected && (
            <button
              onClick={handleDisconnect}
              className="px-3 py-1.5 text-xs font-medium border border-[#DEE2E6] rounded hover:bg-slate-50 transition-colors text-slate-700"
            >
              Disconnect
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <div className="flex flex-1 overflow-hidden">
        {isConnected ? (
          <>
            {/* Sidebar */}
            <aside className="w-64 bg-white border-r border-[#DEE2E6] flex flex-col shrink-0">
              <nav className="p-4 space-y-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 px-2">
                  Database Objects
                </div>
                <button
                  onClick={() => setCurrentTab('EMP')}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded transition-colors text-left ${
                    currentTab === 'EMP'
                      ? 'bg-slate-100 text-[#C74634]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>EMP Table</span>
                </button>

                <button
                  onClick={() => setCurrentTab('DEPT')}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded transition-colors text-left ${
                    currentTab === 'DEPT'
                      ? 'bg-slate-100 text-[#C74634]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>DEPT Table</span>
                </button>

                <button
                  onClick={() => setCurrentTab('BONUS')}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded transition-colors text-left ${
                    currentTab === 'BONUS'
                      ? 'bg-slate-100 text-[#C74634]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Award className="w-4 h-4" />
                  <span>BONUS Table</span>
                </button>
              </nav>

              <div className="mt-auto p-4 bg-slate-50 border-t border-[#DEE2E6]">
                <div className="text-[10px] font-bold text-slate-400 uppercase mb-2">Connection Stats</div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between"><span className="text-slate-500">Host:</span><span className="font-mono">{activeInfo?.host || host}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">SID:</span><span className="font-mono">{activeInfo?.sid || sid}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Port:</span><span className="font-mono">{activeInfo?.port || port}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">User:</span><span className="font-mono">{activeInfo?.user || username}</span></div>
                </div>
              </div>
            </aside>

            {/* Main Area */}
            <main className="flex-1 flex flex-col p-6 overflow-hidden bg-[#F8F9FA]">
              <div className="flex items-center justify-between mb-6 shrink-0">
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">
                    {currentTab === 'EMP' && 'EMP (Employees)'}
                    {currentTab === 'DEPT' && 'DEPT (Departments)'}
                    {currentTab === 'BONUS' && 'BONUS (Bonus Records)'}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {currentTab === 'EMP' && 'Manage organizational workforce data records'}
                    {currentTab === 'DEPT' && 'Manage department structures and location records'}
                    {currentTab === 'BONUS' && 'Track employee compensation and commission allowances'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && fetchData()}
                      placeholder="Search records..."
                      className="px-3 py-1.5 pl-8 bg-white border border-[#DEE2E6] rounded text-sm w-56 focus:outline-none focus:border-[#C74634]"
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2" />
                  </div>
                  <button
                    onClick={fetchData}
                    className="px-3 py-1.5 bg-white border border-[#DEE2E6] rounded text-sm font-medium hover:shadow-sm text-slate-700 transition-colors"
                  >
                    Search
                  </button>
                  <button
                    onClick={openCreateModal}
                    className="px-4 py-2 bg-[#C74634] text-white rounded text-sm font-medium hover:bg-[#b03d2d] transition-colors flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      Add New {currentTab === 'EMP' ? 'Employee' : currentTab === 'DEPT' ? 'Department' : 'Bonus'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Table Container */}
              <div className="flex-1 bg-white border border-[#DEE2E6] rounded-lg shadow-sm overflow-hidden flex flex-col">
                <div className="overflow-auto flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-[#DEE2E6] text-[11px] font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-50">
                      {currentTab === 'EMP' && (
                        <tr>
                          <th className="px-4 py-3">Emp No</th>
                          <th className="px-4 py-3">E-Name</th>
                          <th className="px-4 py-3">Job</th>
                          <th className="px-4 py-3">Mgr</th>
                          <th className="px-4 py-3">Hire Date</th>
                          <th className="px-4 py-3 text-right">Salary</th>
                          <th className="px-4 py-3 text-right">Comm</th>
                          <th className="px-4 py-3">Dept No</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      )}
                      {currentTab === 'DEPT' && (
                        <tr>
                          <th className="px-4 py-3">Dept No</th>
                          <th className="px-4 py-3">Dept Name</th>
                          <th className="px-4 py-3">Location</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      )}
                      {currentTab === 'BONUS' && (
                        <tr>
                          <th className="px-4 py-3">E-Name</th>
                          <th className="px-4 py-3">Job</th>
                          <th className="px-4 py-3 text-right">Salary</th>
                          <th className="px-4 py-3 text-right">Comm</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      )}
                    </thead>
                    <tbody className="text-sm divide-y divide-[#F1F3F5] font-mono">
                      {isLoadingData ? (
                        <tr>
                          <td colSpan={10} className="p-8 text-center text-slate-400 font-sans">
                            Loading database records...
                          </td>
                        </tr>
                      ) : tableData.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="p-8 text-center text-slate-400 font-sans">
                            No records found.
                          </td>
                        </tr>
                      ) : (
                        tableData.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            {currentTab === 'EMP' && (
                              <>
                                <td className="px-4 py-3 font-bold text-slate-700">{item.EMPNO}</td>
                                <td className="px-4 py-3 font-bold text-slate-800">{item.ENAME || '-'}</td>
                                <td className="px-4 py-3 text-slate-600">{item.JOB || '-'}</td>
                                <td className="px-4 py-3 text-slate-400">{item.MGR || '-'}</td>
                                <td className="px-4 py-3 text-slate-600">{item.HIREDATE || '-'}</td>
                                <td className="px-4 py-3 text-right font-medium text-slate-800">
                                  {item.SAL !== null && item.SAL !== undefined ? Number(item.SAL).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}
                                </td>
                                <td className="px-4 py-3 text-right text-slate-500">
                                  {item.COMM !== null && item.COMM !== undefined ? Number(item.COMM).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}
                                </td>
                                <td className="px-4 py-3 font-bold text-[#C74634]">{item.DEPTNO || '-'}</td>
                                <td className="px-4 py-3 text-right font-sans">
                                  <button
                                    onClick={() => openEditModal(item)}
                                    className="text-blue-600 hover:underline mr-3 text-xs font-medium"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleDelete(item.EMPNO)}
                                    className="text-red-600 hover:underline text-xs font-medium"
                                  >
                                    Delete
                                  </button>
                                </td>
                              </>
                            )}
                            {currentTab === 'DEPT' && (
                              <>
                                <td className="px-4 py-3 font-bold text-slate-700">{item.DEPTNO}</td>
                                <td className="px-4 py-3 font-bold text-slate-800">{item.DNAME || '-'}</td>
                                <td className="px-4 py-3 text-slate-600">{item.LOC || '-'}</td>
                                <td className="px-4 py-3 text-right font-sans">
                                  <button
                                    onClick={() => openEditModal(item)}
                                    className="text-blue-600 hover:underline mr-3 text-xs font-medium"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleDelete(item.DEPTNO)}
                                    className="text-red-600 hover:underline text-xs font-medium"
                                  >
                                    Delete
                                  </button>
                                </td>
                              </>
                            )}
                            {currentTab === 'BONUS' && (
                              <>
                                <td className="px-4 py-3 font-bold text-slate-800">{item.ENAME || '-'}</td>
                                <td className="px-4 py-3 text-slate-600">{item.JOB || '-'}</td>
                                <td className="px-4 py-3 text-right font-medium text-slate-800">
                                  {item.SAL !== null && item.SAL !== undefined ? Number(item.SAL).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}
                                </td>
                                <td className="px-4 py-3 text-right text-emerald-600 font-semibold">
                                  {item.COMM !== null && item.COMM !== undefined ? Number(item.COMM).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}
                                </td>
                                <td className="px-4 py-3 text-right font-sans">
                                  <button
                                    onClick={() => openEditModal(item)}
                                    className="text-blue-600 hover:underline mr-3 text-xs font-medium"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleDelete(item._ROWID)}
                                    className="text-red-600 hover:underline text-xs font-medium"
                                  >
                                    Delete
                                  </button>
                                </td>
                              </>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Table Footer */}
                <div className="mt-auto border-t border-[#DEE2E6] p-4 bg-slate-50 flex items-center justify-between text-xs text-slate-500 shrink-0">
                  <span>Showing {tableData.length} entries</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400">
                      Table: {currentTab}
                    </span>
                  </div>
                </div>
              </div>
            </main>
          </>
        ) : (
          /* Disconnected / Connection Screen */
          <main className="flex-1 p-6 overflow-y-auto bg-[#F8F9FA] flex items-center justify-center">
            <div className="max-w-xl w-full bg-white border border-[#DEE2E6] rounded-lg shadow-sm overflow-hidden my-8">
              <div className="p-6 border-b border-[#DEE2E6] bg-white flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <Server className="w-5 h-5 text-[#C74634]" /> Oracle Database Connection
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">Specify connection details to access HIMOTEST database</p>
                </div>
                <div className="w-8 h-8 bg-[#C74634]/10 text-[#C74634] rounded flex items-center justify-center font-bold">
                  11g
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Host</label>
                  <input
                    type="text"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634] focus:outline-none transition-colors"
                    placeholder="61.43.149.14"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Port</label>
                    <input
                      type="number"
                      value={port}
                      onChange={(e) => setPort(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634] focus:outline-none transition-colors"
                      placeholder="1521"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">SID</label>
                    <input
                      type="text"
                      value={sid}
                      onChange={(e) => setSid(e.target.value)}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634] focus:outline-none transition-colors"
                      placeholder="HIMOTEST"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Username</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634] focus:outline-none transition-colors"
                    placeholder="scott"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634] focus:outline-none transition-colors"
                    placeholder="Password (e.g. tiger)"
                  />
                </div>

                <div className="pt-2 flex gap-3">
                  <button
                    onClick={handleTestConnection}
                    disabled={isTesting || isConnecting}
                    className="flex-1 py-2 px-4 bg-white border border-[#DEE2E6] text-slate-700 font-medium rounded text-sm hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5"
                  >
                    {isTesting && <RefreshCw className="w-4 h-4 animate-spin text-[#C74634]" />}
                    <span>Test Connection</span>
                  </button>
                  <button
                    onClick={handleConnect}
                    disabled={isTesting || isConnecting}
                    className="flex-1 py-2 px-4 bg-[#C74634] hover:bg-[#b03d2d] text-white font-medium rounded text-sm shadow-sm transition-colors flex items-center justify-center gap-1.5"
                  >
                    {isConnecting && <RefreshCw className="w-4 h-4 animate-spin" />}
                    <span>Connect Oracle</span>
                  </button>
                </div>

                {testResult && (
                  <div
                    className={`mt-4 p-4 rounded text-xs whitespace-pre-wrap font-mono leading-relaxed border ${
                      testResult.success
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                  >
                    {testResult.text}
                  </div>
                )}
              </div>
            </div>
          </main>
        )}
      </div>

      {/* Footer */}
      <footer className="bg-white border-t border-[#DEE2E6] px-6 py-2.5 flex justify-between items-center text-[10px] text-slate-400 uppercase tracking-widest font-mono shrink-0">
        <div>SID Connectivity: SID=HIMOTEST PROTOCOL=TCP</div>
        <div>Oracle 11g/12c/19c Thick Mode | Session: {activeInfo?.user || 'SCOTT'}</div>
      </footer>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-lg max-w-md w-full border border-[#DEE2E6] overflow-hidden">
            <div className="bg-white px-5 py-4 border-b border-[#DEE2E6] flex justify-between items-center">
              <h3 className="font-bold text-slate-800 text-base">
                {currentTab} Record {editingRow ? 'Edit' : 'New Creation'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold text-xl leading-none">
                &times;
              </button>
            </div>
            <form onSubmit={handleSaveModal} className="p-5 space-y-4">
              {currentTab === 'EMP' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">EMPNO (Emp No) *</label>
                    <input
                      type="number"
                      value={modalForm.empno}
                      onChange={(e) => setModalForm({ ...modalForm, empno: e.target.value })}
                      readOnly={!!editingRow}
                      className={`w-full px-3 py-2 border rounded text-sm font-mono ${
                        editingRow ? 'bg-slate-100 text-slate-500 font-bold border-[#DEE2E6]' : 'border-[#DEE2E6] focus:border-[#C74634]'
                      }`}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">ENAME (E-Name)</label>
                    <input
                      type="text"
                      value={modalForm.ename}
                      onChange={(e) => setModalForm({ ...modalForm, ename: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm focus:border-[#C74634]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">JOB</label>
                    <input
                      type="text"
                      value={modalForm.job}
                      onChange={(e) => setModalForm({ ...modalForm, job: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm focus:border-[#C74634]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">MGR (Manager No)</label>
                      <input
                        type="number"
                        value={modalForm.mgr}
                        onChange={(e) => setModalForm({ ...modalForm, mgr: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">HIREDATE</label>
                      <input
                        type="date"
                        value={modalForm.hiredate}
                        onChange={(e) => setModalForm({ ...modalForm, hiredate: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">SAL (Salary)</label>
                      <input
                        type="number"
                        value={modalForm.sal}
                        onChange={(e) => setModalForm({ ...modalForm, sal: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">COMM (Commission)</label>
                      <input
                        type="number"
                        value={modalForm.comm}
                        onChange={(e) => setModalForm({ ...modalForm, comm: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">DEPTNO (Dept No)</label>
                    <input
                      type="number"
                      value={modalForm.deptno}
                      onChange={(e) => setModalForm({ ...modalForm, deptno: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634]"
                    />
                  </div>
                </div>
              )}

              {currentTab === 'DEPT' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">DEPTNO (Dept No) *</label>
                    <input
                      type="number"
                      value={modalForm.deptno}
                      onChange={(e) => setModalForm({ ...modalForm, deptno: e.target.value })}
                      readOnly={!!editingRow}
                      className={`w-full px-3 py-2 border rounded text-sm font-mono ${
                        editingRow ? 'bg-slate-100 text-slate-500 font-bold border-[#DEE2E6]' : 'border-[#DEE2E6] focus:border-[#C74634]'
                      }`}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">DNAME (Dept Name)</label>
                    <input
                      type="text"
                      value={modalForm.dname}
                      onChange={(e) => setModalForm({ ...modalForm, dname: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm focus:border-[#C74634]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">LOC (Location)</label>
                    <input
                      type="text"
                      value={modalForm.loc}
                      onChange={(e) => setModalForm({ ...modalForm, loc: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm focus:border-[#C74634]"
                    />
                  </div>
                </div>
              )}

              {currentTab === 'BONUS' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">ENAME (E-Name)</label>
                    <input
                      type="text"
                      value={modalForm.ename}
                      onChange={(e) => setModalForm({ ...modalForm, ename: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm focus:border-[#C74634]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">JOB</label>
                    <input
                      type="text"
                      value={modalForm.job}
                      onChange={(e) => setModalForm({ ...modalForm, job: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm focus:border-[#C74634]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">SAL (Salary)</label>
                      <input
                        type="number"
                        value={modalForm.sal}
                        onChange={(e) => setModalForm({ ...modalForm, sal: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">COMM (Commission)</label>
                      <input
                        type="number"
                        value={modalForm.comm}
                        onChange={(e) => setModalForm({ ...modalForm, comm: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DEE2E6] rounded text-sm font-mono focus:border-[#C74634]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {modalError && (
                <div className="text-xs text-rose-600 bg-rose-50 p-2.5 rounded border border-rose-200">
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-white border border-[#DEE2E6] hover:bg-slate-50 text-slate-700 font-medium rounded text-sm transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#C74634] hover:bg-[#b03d2d] text-white font-medium rounded text-sm transition-colors shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

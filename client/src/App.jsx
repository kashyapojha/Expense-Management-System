import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

function Home() {
  const [status, setStatus] = useState('...');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setStatus(data.ok ? 'Server: OK' : 'Server: down'))
      .catch(() => setStatus('Server: down'));
  }, []);

  return (
    <main>
      <h1>Expense Management System</h1>
      <p>{status}</p>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </BrowserRouter>
  );
}
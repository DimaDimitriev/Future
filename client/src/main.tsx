import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import PublicForm from './PublicForm';

const isPublic = location.pathname.startsWith('/f/');

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isPublic ? <PublicForm /> : <App />}</React.StrictMode>
);

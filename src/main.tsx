import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ThemeProvider } from './components/common/ThemeContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <App />
  </ThemeProvider>
);

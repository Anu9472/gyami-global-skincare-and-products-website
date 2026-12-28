import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { installChunkRecovery } from './app/chunkRecovery';
import './styles/global.css';
import './styles/mobile-product-hero.css';
import './styles/mobile-reference.css';
import './styles/customer-pages.css';
import './styles/order-confirmation.css';

installChunkRecovery();

const root = document.getElementById('root');
if (!root) throw new Error('Application root element was not found.');

createRoot(root).render(<StrictMode><App /></StrictMode>);

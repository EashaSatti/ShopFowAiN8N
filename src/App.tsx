/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ChatPage } from './features/chat/ChatPage';
import { HomePage } from './features/home/HomePage';
import { McpToolsPage } from './features/mcp-tools/McpToolsPage';
import { ProductsPage } from './features/products/ProductsPage';
import { SetupPage } from './features/setup/SetupPage';
import { HealthProvider } from './shared/HealthContext';
import { ThemeProvider } from './shared/ThemeContext';
import { Layout } from './shared/components/Layout';

export default function App() {
  return (
    <ThemeProvider>
      <HealthProvider>
        <HashRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/server" element={<McpToolsPage />} />
              <Route path="/setup" element={<SetupPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </HashRouter>
      </HealthProvider>
    </ThemeProvider>
  );
}

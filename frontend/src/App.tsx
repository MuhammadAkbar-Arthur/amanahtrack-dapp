import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ToastProvider } from "./context/ToastContext";
import { Web3Provider } from "./context/Web3Context";
import { Navbar } from "./components/Navbar";
import { ExplorerPage } from "./pages/ExplorerPage";
import { CampaignTrackerPage } from "./pages/CampaignTrackerPage";
import { CreateCampaignPage } from "./pages/CreateCampaignPage";
import { DashboardPage } from "./pages/DashboardPage";
import { AuditPage } from "./pages/AuditPage";

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <Web3Provider>
        <BrowserRouter>
          <div className="min-h-screen bg-slate-50 text-slate-900">
            <Navbar />
            <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
              <Routes>
                <Route path="/" element={<ExplorerPage />} />
                <Route path="/campaign/:id" element={<CampaignTrackerPage />} />
                <Route path="/create" element={<CreateCampaignPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/audit" element={<AuditPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      </Web3Provider>
    </ToastProvider>
  );
};

export default App;

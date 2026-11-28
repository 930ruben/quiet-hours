import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import "./styles/base.css";
import { Loading } from "./components/ui";

const Presenter = lazy(() => import("./apps/presenter/Presenter"));
const Employer = lazy(() => import("./apps/employer/Employer"));
const CafeApp = lazy(() => import("./apps/cafe/CafeApp"));
const Employee = lazy(() => import("./apps/employee/Employee"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <Suspense fallback={<Loading label="Opening Quiet Hours…" />}>
        <Routes>
          <Route path="/presenter" element={<Presenter />} />
          <Route path="/employer" element={<Employer />} />
          <Route path="/cafe" element={<CafeApp />} />
          <Route path="/employee" element={<Employee />} />
          <Route path="*" element={<Navigate to="/presenter" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  </StrictMode>,
);

import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './components/Auth/Login'
import ForgotPassword from './components/Auth/ForgotPassword'
import ResetPassword from './components/Auth/ResetPassword'
import Register from './components/Register/Register'
import AppLayout from './components/Layout/AppLayout'
import Dashboard from './components/Dashboard/Dashboard'
import InventoryPage from './components/Inventory/InventoryPage'
import CatalogPage from './components/Inventory/CatalogPage'
import SuppliersPage from './components/Inventory/SuppliersPage'
import ReferencesPage from './components/References/ReferencesPage'
import LotsMasterPage from './components/Production/LotsMasterPage'
import MonitorPage from './components/Production/MonitorPage'
import OrderSettlementPage from './components/Production/OrderSettlementPage'
import OrdersPage from './components/Purchasing/OrdersPage'
import ReceptionPage from './components/Purchasing/ReceptionPage'
import InspectionsPage from './components/Quality/InspectionsPage'
import DefectsPage from './components/Quality/DefectsPage'
import EntryPage from './components/Finished/EntryPage'
import StockPage from './components/Finished/StockPage'
import MovementsPage from './components/Finished/MovementsPage'
import AdjustmentPage from './components/Finished/AdjustmentPage'
import LiquidationPage from './components/Finished/LiquidationPage'
import ReworkPage from './components/Production/ReworkPage'
import SalesPanel from './components/Sales/SalesPanel'
import SalePage from './components/Sales/SalePage'
import CarteraPage from './components/Sales/CarteraPage'
import InvoicesPage from './components/Sales/InvoicesPage'
import ClientsPage from './components/Sales/ClientsPage'
import PricesPage from './components/Sales/PricesPage'
import ShippingPanel from './components/Shipping/ShippingPanel'
import GuidesPage from './components/Shipping/GuidesPage'
import PendingPage from './components/Shipping/PendingPage'
import DispatchPage from './components/Shipping/DispatchPage'
import ResourcesPage from './components/Production/ResourcesPage'
import UsersPage from './components/Security/UsersPage'
import RolesPage from './components/Security/RolesPage'
import AccessLogPage from './components/Security/AccessLogPage'
import AuditPage from './components/Security/AuditPage'
import LaundryRemissionPage from './components/Laundry/LaundryRemissionPage'
import LaundryReceptionPage from './components/Laundry/LaundryReceptionPage'
import ReportsPage from './components/Reports/ReportsPage'
import TracePage from './components/Traceability/TracePage'
import { TRACE_PERMISSIONS } from './components/Traceability/trace'
import RequirePermission from './components/ui/RequirePermission'

/**
 * Enrutamiento principal. Las rutas públicas (acceso, registro y recuperación de contraseña) van sueltas; las internas
 * cuelgan de `AppLayout` y cada una se protege con `RequirePermission` según el permiso `<módulo>.ver` que exige.
 * `/produccion/planificar` redirige a `/produccion/ordenes`, donde hoy vive la planificación.
 */
function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/recuperar-contrasena" element={<ForgotPassword />} />
        <Route path="/restablecer-contrasena" element={<ResetPassword />} />

        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route
            path="/inventario"
            element={
              <RequirePermission code="inventario.ver">
                <InventoryPage />
              </RequirePermission>
            }
          />
          <Route
            path="/inventario/catalogo"
            element={
              <RequirePermission code="inventario.ver">
                <CatalogPage />
              </RequirePermission>
            }
          />
          <Route
            path="/inventario/proveedores"
            element={
              <RequirePermission code="inventario.ver">
                <SuppliersPage />
              </RequirePermission>
            }
          />
          <Route
            path="/referencias"
            element={
              <RequirePermission code="referencias.ver">
                <ReferencesPage />
              </RequirePermission>
            }
          />
          <Route path="/produccion/planificar" element={<Navigate to="/produccion/ordenes" replace />} />
          <Route
            path="/produccion/ordenes"
            element={
              <RequirePermission code="produccion.ver">
                <LotsMasterPage />
              </RequirePermission>
            }
          />
          <Route
            path="/produccion/monitor"
            element={
              <RequirePermission code="produccion.ver">
                <MonitorPage />
              </RequirePermission>
            }
          />
          <Route
            path="/produccion/recursos"
            element={
              <RequirePermission code="produccion.ver">
                <ResourcesPage />
              </RequirePermission>
            }
          />
          <Route
            path="/produccion/liquidacion"
            element={
              <RequirePermission code="produccion.ver">
                <OrderSettlementPage />
              </RequirePermission>
            }
          />
          <Route
            path="/produccion/reprocesos"
            element={
              <RequirePermission code="produccion.ver">
                <ReworkPage />
              </RequirePermission>
            }
          />
          <Route
            path="/compras/ordenes"
            element={
              <RequirePermission code="compras.ver">
                <OrdersPage />
              </RequirePermission>
            }
          />
          <Route
            path="/compras/recepcion"
            element={
              <RequirePermission code="compras.ver">
                <ReceptionPage />
              </RequirePermission>
            }
          />
          <Route
            path="/calidad/inspecciones"
            element={
              <RequirePermission code="calidad.ver">
                <InspectionsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/calidad/defectos"
            element={
              <RequirePermission code="calidad.ver">
                <DefectsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/producto-terminado/ingreso"
            element={
              <RequirePermission code="producto_terminado.ver">
                <EntryPage />
              </RequirePermission>
            }
          />
          <Route
            path="/producto-terminado/existencias"
            element={
              <RequirePermission code="producto_terminado.ver">
                <StockPage />
              </RequirePermission>
            }
          />
          <Route
            path="/producto-terminado/ajuste"
            element={
              <RequirePermission code="producto_terminado.ver">
                <AdjustmentPage />
              </RequirePermission>
            }
          />
          <Route
            path="/producto-terminado/liquidacion"
            element={
              <RequirePermission code="producto_terminado.ver">
                <LiquidationPage />
              </RequirePermission>
            }
          />
          <Route
            path="/producto-terminado/movimientos"
            element={
              <RequirePermission code="producto_terminado.ver">
                <MovementsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/ventas/panel"
            element={
              <RequirePermission code="ventas.ver">
                <SalesPanel />
              </RequirePermission>
            }
          />
          <Route
            path="/ventas/nueva"
            element={
              <RequirePermission code="ventas.gestionar">
                <SalePage />
              </RequirePermission>
            }
          />
          <Route
            path="/ventas/cartera"
            element={
              <RequirePermission code="ventas.ver">
                <CarteraPage />
              </RequirePermission>
            }
          />
          <Route
            path="/ventas/facturas"
            element={
              <RequirePermission code="ventas.ver">
                <InvoicesPage />
              </RequirePermission>
            }
          />
          <Route
            path="/ventas/clientes"
            element={
              <RequirePermission code="ventas.ver">
                <ClientsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/ventas/precios"
            element={
              <RequirePermission code="ventas.ver">
                <PricesPage />
              </RequirePermission>
            }
          />
          <Route
            path="/envios/panel"
            element={
              <RequirePermission code="envios.ver">
                <ShippingPanel />
              </RequirePermission>
            }
          />
          <Route
            path="/envios/guias"
            element={
              <RequirePermission code="envios.ver">
                <GuidesPage />
              </RequirePermission>
            }
          />
          <Route
            path="/envios/pendientes"
            element={
              <RequirePermission code="envios.ver">
                <PendingPage />
              </RequirePermission>
            }
          />
          <Route
            path="/envios/relaciones"
            element={
              <RequirePermission code="envios.ver">
                <DispatchPage />
              </RequirePermission>
            }
          />
          <Route
            path="/seguridad/usuarios"
            element={
              <RequirePermission code="seguridad.ver">
                <UsersPage />
              </RequirePermission>
            }
          />
          <Route
            path="/seguridad/roles"
            element={
              <RequirePermission code="seguridad.ver">
                <RolesPage />
              </RequirePermission>
            }
          />
          <Route
            path="/seguridad/accesos"
            element={
              <RequirePermission code="seguridad.accesos">
                <AccessLogPage />
              </RequirePermission>
            }
          />
          <Route
            path="/seguridad/auditoria"
            element={
              <RequirePermission code="seguridad.auditoria">
                <AuditPage />
              </RequirePermission>
            }
          />
          <Route
            path="/lavanderia/remisiones"
            element={
              <RequirePermission code="lavanderia.ver">
                <LaundryRemissionPage />
              </RequirePermission>
            }
          />
          <Route
            path="/lavanderia/recepcion"
            element={
              <RequirePermission code="lavanderia.ver">
                <LaundryReceptionPage />
              </RequirePermission>
            }
          />
          <Route
            path="/trazabilidad"
            element={
              <RequirePermission code={TRACE_PERMISSIONS}>
                <TracePage />
              </RequirePermission>
            }
          />
          <Route
            path="/trazabilidad/lote/:codigo"
            element={
              <RequirePermission code={TRACE_PERMISSIONS}>
                <TracePage />
              </RequirePermission>
            }
          />
          <Route
            path="/trazabilidad/factura/:numero"
            element={
              <RequirePermission code={TRACE_PERMISSIONS}>
                <TracePage />
              </RequirePermission>
            }
          />
          <Route
            path="/reportes"
            element={
              <RequirePermission code="reportes.ver">
                <ReportsPage />
              </RequirePermission>
            }
          />
        </Route>

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Router>
  )
}

export default App

import { escapeHtml } from '../../shared/format';
import type { OperationsState } from '../state/OperationsStore';

interface SeedAccount {
  label: string;
  role: string;
  usuario: string;
  password: string;
}

const SEED_ACCOUNTS: SeedAccount[] = [
  { label: 'Administrador', role: 'Control total', usuario: 'admin', password: 'Admin123!' },
  { label: 'Atención al cliente', role: 'Crea comandas (sin costos)', usuario: 'atencion', password: 'Taller123!' },
  { label: 'Diseñador', role: 'Artes y SVG', usuario: 'disenador', password: 'Taller123!' },
  { label: 'Plotter', role: 'Corte vinilo / impresión', usuario: 'plotter', password: 'Taller123!' },
  { label: 'Corte Láser', role: 'MDF / acrílico / grabado', usuario: 'corte_laser', password: 'Taller123!' },
  { label: 'DTF', role: 'Impresión textil', usuario: 'dtf', password: 'Taller123!' },
  { label: 'Fabricador', role: 'ACM / Corpóreos / Neón', usuario: 'fabricador', password: 'Taller123!' },
  { label: 'Armador', role: 'Ensamblaje LED', usuario: 'armador', password: 'Taller123!' },
  { label: 'Ayudante auxiliar', role: 'Apoyo de taller', usuario: 'auxiliar', password: 'Taller123!' },
  { label: 'Instalador', role: 'Montaje en sitio', usuario: 'instalador', password: 'Taller123!' },
];

export class LoginView {
  private readonly container: HTMLElement;
  private lastUserInput = '';
  private lastPassVisible = false;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  setCredentials(usuario: string, password: string): void {
    this.lastUserInput = usuario;
    const u = document.getElementById('login-usuario') as HTMLInputElement | null;
    const p = document.getElementById('login-password') as HTMLInputElement | null;
    if (u) u.value = usuario;
    if (p) p.value = password;
    if (p) p.focus();
  }

  togglePasswordVisibility(): void {
    this.lastPassVisible = !this.lastPassVisible;
    const p = document.getElementById('login-password') as HTMLInputElement | null;
    const btn = document.getElementById('btn-toggle-pass');
    if (p) p.type = this.lastPassVisible ? 'text' : 'password';
    if (btn) btn.textContent = this.lastPassVisible ? 'Ocultar' : 'Mostrar';
  }

  render(state: OperationsState): void {
    const modeBanner =
      state.backendMode === 'demo'
        ? `<div class="status-banner is-warn">
            <b>Modo Demo (localStorage):</b> la API local no respondió, así que puedes probar los 10 roles (incluido Corte Láser) en almacenamiento local.
          </div>`
        : `<div class="status-banner is-good">
            <b>SQLite Live conectado:</b> tus credenciales se validan contra la tabla <code>empleados</code> y registran sesión en <code>sesiones_empleados</code>.
          </div>`;

    const errorHtml = state.authError
      ? `<div class="alert alert-danger" role="alert">${escapeHtml(state.authError)}</div>`
      : '';

    this.container.innerHTML = `
      <div class="login-shell">
        <div class="card card-accent login-card">
          <div class="row between">
            <div>
              <span class="card-title">Portal interno</span>
              <h2 class="tv-title">Acceso Equipo</h2>
            </div>
            <span class="pill">10 ROLES</span>
          </div>
          <p class="muted small">
            Ingresa con tu usuario del taller o administrador para abrir tu bandeja de trabajo.
          </p>
          ${modeBanner}
          ${errorHtml}
          <form id="login-form" class="form-stack" novalidate>
            <div>
              <label class="lbl" for="login-usuario">Usuario</label>
              <input
                type="text"
                id="login-usuario"
                name="usuario"
                class="inp inp-lg"
                placeholder="Ej. admin, corte_laser o fabricador"
                value="${escapeHtml(this.lastUserInput)}"
                autocomplete="username"
                required
              />
            </div>
            <div>
              <div class="row between">
                <label class="lbl" for="login-password">Contraseña</label>
                <button type="button" id="btn-toggle-pass" class="link-muted" data-action="toggle-pass">
                  ${this.lastPassVisible ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              <input
                type="${this.lastPassVisible ? 'text' : 'password'}"
                id="login-password"
                name="password"
                class="inp inp-lg"
                placeholder="••••••••"
                autocomplete="current-password"
                required
              />
            </div>
            <button type="submit" class="btn btn-primary btn-lg full" ${state.authLoading ? 'disabled' : ''}>
              ${state.authLoading ? 'Validando acceso…' : 'Iniciar sesión'}
            </button>
          </form>

          <div class="row between top-gap">
            <button type="button" class="link-muted" data-action="nav-page" data-arg="landing">← Volver al inicio</button>
            <button type="button" class="link-accent" data-action="nav-page" data-arg="consulta">Soy cliente (consultar comanda)</button>
          </div>
        </div>

        <details class="card seed-details">
          <summary class="seed-summary">
            <span>Cuentas semilla de prueba — 10 roles (incluido Corte Láser)</span>
            <span class="muted tiny">Ver / ocultar</span>
          </summary>
          <p class="muted tiny">
            Clic en <strong>Rellenar</strong> para cargar el usuario y contraseña en el formulario. En producción estas cuentas deben rotarse o desactivarse.
          </p>
          <div class="seed-grid">
            ${SEED_ACCOUNTS.map(
              (acc) => `
                <div class="seed-row">
                  <div>
                    <b class="small">${escapeHtml(acc.label)}</b>
                    <span class="muted tiny block">${escapeHtml(acc.usuario)} · ${escapeHtml(acc.role)}</span>
                  </div>
                  <button
                    type="button"
                    class="btn-mini"
                    data-action="fill-login"
                    data-user="${escapeHtml(acc.usuario)}"
                    data-pass="${escapeHtml(acc.password)}"
                  >
                    Rellenar
                  </button>
                </div>
              `,
            ).join('')}
          </div>
        </details>
      </div>
    `;
  }
}

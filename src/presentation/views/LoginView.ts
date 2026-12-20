import { escapeHtml } from '../../shared/format';
import type { OperationsState } from '../state/OperationsStore';

const DEMO_USERS: ReadonlyArray<{ label: string; usuario: string }> = [
  { label: 'Administrador', usuario: 'admin' },
  { label: 'Atención al cliente', usuario: 'atencion' },
  { label: 'Diseñador', usuario: 'disenador' },
  { label: 'Plotter', usuario: 'plotter' },
  { label: 'Corte Láser', usuario: 'corte_laser' },
  { label: 'DTF', usuario: 'dtf' },
  { label: 'Fabricador', usuario: 'fabricador' },
  { label: 'Armador', usuario: 'armador' },
  { label: 'Ayudante auxiliar', usuario: 'auxiliar' },
  { label: 'Instalador', usuario: 'instalador' },
];

export class LoginView {
  private readonly container: HTMLElement;
  private lastUserInput = '';
  private lastPassVisible = false;
  private lastCodeVisible = false;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  setUsername(usuario: string): void {
    this.lastUserInput = usuario;
    const u = document.getElementById('login-usuario') as HTMLInputElement | null;
    const p = document.getElementById('login-password') as HTMLInputElement | null;
    if (u) u.value = usuario;
    if (p) p.focus();
  }

  togglePasswordVisibility(): void {
    this.lastPassVisible = !this.lastPassVisible;
    const p = document.getElementById('login-password') as HTMLInputElement | null;
    const btn = document.getElementById('btn-toggle-pass');
    if (p) p.type = this.lastPassVisible ? 'text' : 'password';
    if (btn) btn.textContent = this.lastPassVisible ? 'Ocultar' : 'Mostrar';
  }

  toggleCodeVisibility(): void {
    this.lastCodeVisible = !this.lastCodeVisible;
    const inp = document.getElementById('staff-access-code') as HTMLInputElement | null;
    const btn = document.getElementById('btn-toggle-staff-code');
    if (inp) inp.type = this.lastCodeVisible ? 'text' : 'password';
    if (btn) btn.textContent = this.lastCodeVisible ? 'Ocultar' : 'Mostrar';
  }

  render(state: OperationsState): void {
    let statusBanner = '';
    if (!state.serviceAvailable) {
      statusBanner = `<div class="status-banner is-warn">
        El acceso del equipo no está conectado en este entorno. Inicia el servidor del taller para ingresar.
      </div>`;
    } else if (state.isDemoMode) {
      statusBanner = `<div class="status-banner is-warn">
        Entorno de demostración habilitado explícitamente.
      </div>`;
    }

    // Paso 1: pantalla de código estándar para todos los trabajadores
    if (!state.staffGateUnlocked) {
      const gateErrorHtml = state.staffGateError
        ? `<div class="alert alert-danger" role="alert">${escapeHtml(state.staffGateError)}</div>`
        : '';

      this.container.innerHTML = `
        <div class="login-shell">
          <div class="card card-accent login-card">
            <div>
              <span class="card-title">Trabajadores</span>
              <h2 class="tv-title">Código de acceso</h2>
            </div>
            <p class="muted small">
              Ingresa el código interno del equipo para continuar al inicio de sesión.
            </p>
            ${statusBanner}
            ${gateErrorHtml}
            <form id="staff-code-form" class="form-stack" novalidate>
              <div>
                <div class="row between">
                  <label class="lbl" for="staff-access-code">Código de trabajadores</label>
                  <button type="button" id="btn-toggle-staff-code" class="link-muted" data-action="toggle-staff-code">
                    ${this.lastCodeVisible ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                <input
                  type="${this.lastCodeVisible ? 'text' : 'password'}"
                  id="staff-access-code"
                  name="code"
                  class="inp inp-lg"
                  placeholder="Ingresa el código del equipo"
                  autocomplete="off"
                  required
                />
              </div>
              <button type="submit" class="btn btn-primary btn-lg full" ${state.staffGateLoading || !state.serviceAvailable ? 'disabled' : ''}>
                ${state.staffGateLoading ? 'Verificando…' : 'Continuar'}
              </button>
            </form>

            <div class="row between top-gap">
              <button type="button" class="link-muted" data-action="nav-page" data-arg="landing">Volver al inicio</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // Paso 2: inicio de sesión con usuario y contraseña
    const errorHtml = state.authError
      ? `<div class="alert alert-danger" role="alert">${escapeHtml(state.authError)}</div>`
      : '';

    const demoHelperHtml = state.isDemoMode
      ? `
        <details class="card seed-details">
          <summary class="seed-summary">
            <span>Usuarios disponibles en entorno de prueba</span>
            <span class="muted tiny">Ver / ocultar</span>
          </summary>
          <p class="muted tiny">
            Selecciona un usuario para rellenar el campo. Las contraseñas no se incrustan en la interfaz pública.
          </p>
          <div class="seed-grid">
            ${DEMO_USERS.map(
              (acc) => `
                <div class="seed-row">
                  <div>
                    <b class="small">${escapeHtml(acc.label)}</b>
                    <span class="muted tiny block">${escapeHtml(acc.usuario)}</span>
                  </div>
                  <button
                    type="button"
                    class="btn-mini"
                    data-action="fill-login"
                    data-user="${escapeHtml(acc.usuario)}"
                  >
                    Usar
                  </button>
                </div>
              `,
            ).join('')}
          </div>
        </details>
      `
      : '';

    this.container.innerHTML = `
      <div class="login-shell">
        <div class="card card-accent login-card">
          <div>
            <span class="card-title">Trabajadores</span>
            <h2 class="tv-title">Iniciar sesión</h2>
          </div>
          <p class="muted small">
            Accede con tu cuenta de Pugblicidad para gestionar tus órdenes y etapas asignadas.
          </p>
          ${statusBanner}
          ${errorHtml}
          <form id="login-form" class="form-stack" novalidate>
            <div>
              <label class="lbl" for="login-usuario">Usuario</label>
              <input
                type="text"
                id="login-usuario"
                name="usuario"
                class="inp inp-lg"
                placeholder="Tu usuario"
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
            <button type="submit" class="btn btn-primary btn-lg full" ${state.authLoading || !state.serviceAvailable ? 'disabled' : ''}>
              ${state.authLoading ? 'Validando…' : 'Entrar'}
            </button>
          </form>

          <div class="row between top-gap">
            <button type="button" class="link-muted" data-action="nav-page" data-arg="landing">Volver al inicio</button>
            <button type="button" class="link-muted" data-action="lock-staff-gate">Cambiar código</button>
          </div>
        </div>
        ${demoHelperHtml}
      </div>
    `;
  }
}

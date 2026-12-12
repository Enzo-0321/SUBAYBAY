document.addEventListener('DOMContentLoaded', () => {
  const signInForm = document.getElementById('sign-in');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const loginStatus = document.getElementById('login-status');
  const showPasswordButton = document.querySelector('.visibility');
  const continueViewerButton = document.getElementById('continue-viewer');
  const signInDialog = document.getElementById('signinModal');
  const submitButton = signInForm.querySelector('[type="submit"]');
  const infoDialog = document.getElementById('info');
  const dialogTitle = document.getElementById('dialog-title');
  const dialogCopy = document.getElementById('dialog-copy');

  function togglePassword() {
    if (!passwordInput || !showPasswordButton) return;
    if (passwordInput.type === 'password') {
      passwordInput.type = 'text';
      showPasswordButton.setAttribute('aria-label', 'Hide password');
    } else {
      passwordInput.type = 'password';
      showPasswordButton.setAttribute('aria-label', 'Show password');
    }
  }

  const dialogMessages = {
    reset: {
      title: 'Password reset',
      message: 'Contact the DILG office for help resetting your password.'
    },
    help: {
      title: 'Sign-in help',
      message: 'Use the username issued by the DILG Municipal Office, such as superadmin, captain_<barangay> (e.g., captain_poblacion) or secretary_<barangay> (e.g., secretary_poblacion). If you do not know your password, ask the DILG office to reset it.'
    },
    privacy: {
      title: 'Privacy',
      message: 'Your sign-in is kept in a secure session cookie that ends when you sign out, close the browser, or stay idle for two hours. Passwords are stored only as one-way hashes.'
    },
    contacts: {
      title: 'Contacts',
      message: 'For account assistance, contact the DILG Municipal Office in Talisay, Camarines Norte.'
    }
  };

  function openDialog(event) {
    const dialogType = event.currentTarget.dataset.dialog;
    const message = dialogMessages[dialogType];
    if (!message || !infoDialog) return;

    dialogTitle.textContent = message.title;
    dialogCopy.textContent = message.message;
    infoDialog.showModal();
  }

  signInForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    loginStatus.textContent = 'Signing in.';
    delete loginStatus.dataset.state;

    const result = await SubaybayAuth.login(usernameInput.value, passwordInput.value);
    if (!result.ok) {
      loginStatus.textContent = result.message;
      loginStatus.dataset.state = 'error';
      submitButton.disabled = false;
      return;
    }

    signInForm.reset(); submitButton.disabled = false;
    loginStatus.textContent = "";
    if (signInDialog?.open) signInDialog.close();
    try { localStorage.setItem("subaybay-session-changed", String(Date.now())); } catch { /* storage may be blocked */ }
    window.location.assign(result.user.home);
  });

  if (signInDialog) {
    document.getElementById('openSigninModal').addEventListener('click', () => signInDialog.showModal());
    document.getElementById('close-sign-in').addEventListener('click', () => signInDialog.close());
    signInDialog.addEventListener('close', () => {
      signInForm.reset();
      passwordInput.type = 'password';
      showPasswordButton.setAttribute('aria-label', 'Show password');
      loginStatus.textContent = '';
      delete loginStatus.dataset.state;
      signInDialog.scrollTop = 0;
    });
  }

  if (showPasswordButton) {
    showPasswordButton.addEventListener('click', togglePassword);
  }

  if (continueViewerButton) {
    continueViewerButton.addEventListener('click', () => {
      window.location.assign('viewer/viewer.html');
    });
  }

  const dialogButtons = document.querySelectorAll('[data-dialog]');
  for (const button of dialogButtons) {
    button.addEventListener('click', openDialog);
  }

  if (infoDialog) {
    const closeBtn = infoDialog.querySelector('.close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => infoDialog.close());
    }
  }
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    signInForm.reset(); submitButton.disabled = false;
    loginStatus.textContent = ""; delete loginStatus.dataset.state;
    passwordInput.type = "password";
    showPasswordButton?.setAttribute("aria-label", "Show password");
  });
});

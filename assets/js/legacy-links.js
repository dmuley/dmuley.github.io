(() => {
  const links = {
    '#research': 'research',
    '#teaching': 'teaching',
    '#cv': 'cv'
  };

  function redirectLegacyHash() {
    const destination = links[window.location.hash];
    if (destination) {
      window.location.replace(new URL(`${destination}/`, document.querySelector('.site-name').href));
    }
  }

  window.addEventListener('hashchange', redirectLegacyHash);
  redirectLegacyHash();
})();

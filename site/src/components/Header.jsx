export default function Header() {
  return (
    <header className="site-header">
      <a href="/" className="logo" aria-label="tec-mapkit home">
        <span className="logo-mark" aria-hidden="true" />
        tec-mapkit
      </a>
      <nav>
        <a href="#demo">Demo</a>
        <a href="#install">Install</a>
        <a href="#pricing">Pricing</a>
        <a href="#docs">Docs</a>
        <a href="https://github.com/Kiztbz/tec-mapkit" rel="noopener">GitHub</a>
        <a href="https://www.npmjs.com/package/tec-mapkit" rel="noopener">npm</a>
      </nav>
    </header>
  );
}

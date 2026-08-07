export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <div className="logo small">tec-mapkit</div>
          <div className="dim">© 2026 Kiztbz. MIT.</div>
        </div>
        <nav className="footer-nav">
          <a href="https://github.com/Kiztbz/tec-mapkit" rel="noopener">GitHub</a>
          <a href="https://www.npmjs.com/package/tec-mapkit" rel="noopener">npm</a>
          <a href="https://github.com/Kiztbz/tec-mapkit/issues" rel="noopener">Issues</a>
        </nav>
      </div>
      <div className="footer-fine">
        The map above is the real bundled campus basemap — OpenStreetMap-derived, credited
        via the attribution control in its corner, same as any tec-mapkit install.
      </div>
    </footer>
  );
}

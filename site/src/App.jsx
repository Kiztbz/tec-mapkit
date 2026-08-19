import Header from './components/Header.jsx';
import Hero from './components/Hero.jsx';
import LiveDemo from './components/LiveDemo.jsx';
import Features from './components/Features.jsx';
import Quickstart from './components/Quickstart.jsx';
import Pricing from './components/Pricing.jsx';
import Docs from './components/Docs.jsx';
import Pitch from './components/Pitch.jsx';
import Footer from './components/Footer.jsx';

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <LiveDemo />
        <Features />
        <Quickstart />
        <Pricing />
        <Docs />
        <Pitch />
      </main>
      <Footer />
    </>
  );
}

import React, { useState, useEffect } from 'react';
import { Menu, X, ChevronRight, Lock } from 'lucide-react';
import { Section } from '@/types';
import { Logo } from './Logo';

interface NavbarProps {
  activeSection: Section;
  onNavigate: (section: Section) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeSection, onNavigate }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { id: Section.Home, label: 'Home' },
    { id: Section.Services, label: 'Services' },
    { id: Section.AdPlacements, label: 'Ad Placements' },
    { id: Section.Blogs, label: 'Blogs' },
    { id: Section.About, label: 'About' },
    { id: Section.Careers, label: 'Careers' },
    { id: Section.Contact, label: 'Contact' },
  ];

  const handleNavClick = (section: Section) => {
    onNavigate(section);
    setIsOpen(false);
  };

  return (
    <nav
      className={`fixed w-full z-50 transition-all duration-300 ${
        scrolled ? 'bg-slate-950/80 backdrop-blur-xl border-b border-slate-800 shadow-2xl' : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          <div className="flex items-center cursor-pointer group" onClick={() => handleNavClick(Section.Home)}>
            <div className="transform group-hover:scale-105 transition-transform duration-300">
              <Logo className="h-10 w-10" withText={true} />
            </div>
          </div>
          
          <div className="hidden lg:block">
            <div className="ml-6 flex items-center space-x-4 xl:space-x-6">
              {navLinks.map((link) => (
                <button
                  key={link.id}
                  onClick={() => handleNavClick(link.id)}
                  aria-current={activeSection === link.id ? 'page' : undefined}
                  className={`relative px-1 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-200 group ${
                    activeSection === link.id
                      ? 'text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {link.label}
                  {/* Animated Underline */}
                  <span className={`absolute bottom-0 left-0 w-full h-0.5 bg-brand-400 transform origin-left transition-transform duration-300 ${
                    activeSection === link.id ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                  }`}></span>
                </button>
              ))}
              
              <div className="h-6 w-px bg-slate-800 mx-1 xl:mx-2 shrink-0"></div>

              <button
                onClick={() => handleNavClick(Section.Auth)}
                className={`text-xs font-semibold px-3.5 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 border shrink-0 ${
                  activeSection === Section.Auth
                    ? 'bg-slate-800 text-brand-300 border-brand-500/50 shadow-md shadow-brand-500/10'
                    : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-700/80'
                }`}
              >
                <Lock className="w-3.5 h-3.5 text-brand-400" />
                <span>Portal Login</span>
              </button>

              <button 
                onClick={() => handleNavClick(Section.Contact)}
                className="bg-brand-600 hover:bg-brand-500 text-white px-4 xl:px-5 py-2.5 rounded-full text-sm font-medium whitespace-nowrap transition-all transform hover:scale-105 shadow-lg shadow-brand-900/50 flex items-center shrink-0 ring-2 ring-transparent hover:ring-brand-400/50"
              >
                Get in Touch <ChevronRight className="ml-1 h-4 w-4" />
              </button>
            </div>
          </div>
          
          <div className="-mr-2 flex lg:hidden">
            <button
              onClick={() => setIsOpen(!isOpen)}
              aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isOpen}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] p-2.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 focus:outline-none transition-colors"
            >
              {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Menu */}
      <div className={`lg:hidden bg-slate-900/95 backdrop-blur-xl border-b border-slate-800 transition-all duration-300 ease-in-out ${isOpen ? 'max-h-[calc(100dvh-5rem)] opacity-100 overflow-y-auto' : 'max-h-0 opacity-0 overflow-hidden'}`}>
        <div className="px-3 sm:px-6 pt-2 pb-5 space-y-1">
          {navLinks.map((link) => (
            <button
              key={link.id}
              onClick={() => handleNavClick(link.id)}
              aria-current={activeSection === link.id ? 'page' : undefined}
              className={`block w-full text-left px-3.5 py-3 min-h-[44px] rounded-lg text-base font-medium transition-colors ${
                activeSection === link.id
                  ? 'text-white bg-slate-800 border-l-4 border-brand-500'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              {link.label}
            </button>
          ))}
          
          <div className="border-t border-slate-800 pt-3 mt-2 px-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button 
              onClick={() => handleNavClick(Section.Auth)}
              className="w-full min-h-[44px] bg-slate-800 hover:bg-slate-700 text-white px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 border border-slate-700"
            >
              <Lock className="w-4 h-4 text-brand-400" />
              <span>Portal Login</span>
            </button>

            <button 
              onClick={() => handleNavClick(Section.Contact)}
              className="w-full min-h-[44px] bg-brand-600 hover:bg-brand-500 text-white px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-center shadow-lg"
            >
              Get in Touch <ChevronRight className="ml-1 h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
};

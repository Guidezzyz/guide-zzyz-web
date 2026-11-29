import { Link, useLocation } from "react-router";
import { motion, AnimatePresence } from "motion/react";
import { Menu, X } from "lucide-react";
import { useState, useEffect } from "react";
import Logo from "@/assets/nav/logo.png";

export default function Navbar() {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const isHomePage = location.pathname === "/";

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);

    const handleScroll = () => {
      if (window.innerWidth >= 768) {
        setScrolled(window.scrollY > window.innerHeight * 0.8);
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => {
      window.removeEventListener("resize", checkMobile);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const navLinks = [
    { path: "/", label: "首页" },
    { path: "/community", label: "论坛" },
    { path: "/join-us", label: "加入我们" },
  ];
  const lightNavbar = isMobile || !isHomePage || scrolled;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 transition-all duration-300">
      <div
        className={`absolute inset-0 -z-10 border-b transition-all duration-300 ${
          lightNavbar
            ? "border-slate-200/50 bg-white/90 shadow-lg backdrop-blur-xl"
            : "border-transparent bg-transparent"
        }`}
      />
      <div className="container-custom relative">
        <div className="flex h-16 items-center justify-between lg:h-20">
          <Link to="/" className="flex items-center gap-3">
            <motion.div whileHover={{ scale: 1.05 }} className="flex h-10 items-center lg:h-12">
              <img src={Logo} alt="求学指南酱" className="h-10 w-10 object-contain" />
            </motion.div>
            <span className={`whitespace-nowrap text-xl font-extrabold transition-colors lg:text-2xl ${lightNavbar ? "text-slate-900" : "text-white"}`}>
              求学指南酱
            </span>
          </Link>

          <div className="hidden items-center md:flex">
            {navLinks.map((link, index) => (
              <Link
                key={link.path}
                to={link.path}
                className="relative py-2"
                style={{
                  paddingLeft: "24px",
                  paddingRight: index === navLinks.length - 1 ? "0px" : "24px",
                  marginRight: index === navLinks.length - 1 ? "0px" : "18px",
                }}
              >
                <span
                  className={`text-[21px] font-semibold transition-colors ${
                    location.pathname === link.path
                      ? lightNavbar ? "text-[#0067D1]" : "text-white"
                      : lightNavbar ? "text-slate-500 hover:text-[#0067D1]" : "text-white/80 hover:text-white"
                  }`}
                >
                  {link.label}
                </span>
                {location.pathname === link.path && (
                  <motion.div
                    layoutId="navbar-indicator"
                    className={`absolute bottom-0 h-1 rounded-full ${lightNavbar ? "bg-[#0067D1]" : "bg-white"}`}
                    style={{ left: "20px", right: index === navLinks.length - 1 ? "-4px" : "20px" }}
                    initial={false}
                    transition={{ type: "spring", stiffness: 400, damping: 35 }}
                  />
                )}
              </Link>
            ))}
          </div>

          <button
            aria-label={mobileMenuOpen ? "关闭导航菜单" : "打开导航菜单"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className={`p-2 md:hidden ${lightNavbar ? "text-slate-900" : "text-white"}`}
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex min-h-[30vh] flex-col gap-2 border-t border-slate-200 bg-white/95 py-4 shadow-xl backdrop-blur-xl md:hidden"
            >
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-6 py-4 text-center text-lg font-bold ${
                    location.pathname === link.path ? "text-[#0067D1]" : "text-slate-900 hover:text-[#0067D1]"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </nav>
  );
}

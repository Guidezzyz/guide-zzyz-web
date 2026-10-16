import { Outlet } from "react-router-dom";
import { motion } from "motion/react";

export default function Community() {
  return (
    <div className="min-h-screen bg-[#F5F5F5] pb-16 pt-28 md:pb-20 md:pt-32">
      <div className="container-custom max-w-5xl">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-10 text-center md:mb-12"
        >
          <h1 className="mb-4 text-4xl font-extrabold text-black md:mb-6 md:text-5xl lg:text-6xl">
            论坛
          </h1>
          <p className="text-lg md:text-xl" style={{ color: '#707070' }}>
            与大家分享你的想法和见解
          </p>
        </motion.div>

        <Outlet />
      </div>
    </div>
  );
}

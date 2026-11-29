import { Outlet } from "react-router-dom";
import { motion } from "motion/react";

const forumHighlights = [
  "学习方法与成长经验",
  "升学选择与校园生活",
  "来自学长学姐的真实分享",
];

export default function Community() {
  return (
    <main className="forum-page">
      <section className="forum-hero">
        <div className="forum-hero__inner">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="forum-hero__copy"
          >
            <h1 className="forum-title">论坛</h1>
            <p className="forum-description">
              学习、升学与大学生活的真实经验分享。看看别人的故事，也为自己的下一步找些灵感。
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="forum-highlights"
          >
            <p className="forum-highlights__title">在这里发现</p>
            <div className="forum-highlights__list">
              {forumHighlights.map((item, index) => (
                <div key={item} className="forum-highlights__item">
                  <span className="forum-highlights__number">0{index + 1}</span>
                  {item}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      <section className="forum-content">
        <div className="forum-content__inner">
          <Outlet />
        </div>
      </section>
    </main>
  );
}
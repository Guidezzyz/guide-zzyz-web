import { useCallback, useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  adminForumAPI,
  type AdminAnnouncement,
  type AdminAuditLog,
  type AdminContactMessage,
  type AdminSubmission,
  type AdminForumComment,
  type AdminForumPost,
  type AdminForumReport,
  type AdminUser,
  type CohortRule,
} from "../lib/api";
import {
  AdminLayout,
  ADMIN_PAGE_META,
  type AdminTab,
} from "../admin/AdminLayout";
import {
  AdminsSection,
  AnnouncementsSection,
  AuditSection,
  CohortsSection,
  ForumSection,
  MessagesSection,
  OverviewSection,
  ReportsSection,
  SubmissionsSection,
  UsersSection,
  type RunAction,
} from "../admin/AdminSections";

function initialTab(): AdminTab {
  const requested = new URLSearchParams(window.location.search).get(
    "tab",
  ) as AdminTab | null;
  return requested && ADMIN_PAGE_META[requested] ? requested : "overview";
}

export default function AdminForum() {
  const { user } = useAuth();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [posts, setPosts] = useState<AdminForumPost[]>([]);
  const [comments, setComments] = useState<Record<string, AdminForumComment[]>>(
    {},
  );
  const [reports, setReports] = useState<AdminForumReport[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [cohorts, setCohorts] = useState<CohortRule[]>([]);
  const [messages, setMessages] = useState<AdminContactMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [submissions, setSubmissions] = useState<AdminSubmission[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [
        nextPosts,
        nextReports,
        nextUsers,
        nextCohorts,
        nextMessages,
        nextAudit,
        nextAnnouncements,
        nextSubmissions,
      ] = await Promise.all([
        adminForumAPI.listPosts(),
        adminForumAPI.listReports(),
        adminForumAPI.listUsers(),
        adminForumAPI.listCohortRules(),
        adminForumAPI.listContactMessages(),
        adminForumAPI.listAuditLogs(),
        adminForumAPI.listAnnouncements(),
        adminForumAPI.listSubmissions(),
      ]);
      setPosts(nextPosts);
      setReports(nextReports);
      setUsers(nextUsers);
      setCohorts(nextCohorts);
      setMessages(nextMessages);
      setAuditLogs(nextAudit);
      setAnnouncements(nextAnnouncements);
      setSubmissions(nextSubmissions);
    } catch (value) {
      setError((value as { message?: string }).message ?? "无法加载管理数据");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") void loadAll();
  }, [loadAll, user?.role]);

  if (!user)
    return (
      <PageMessage
        title="请先登录管理员账号"
        description="登录后才能访问管理中心。"
      />
    );
  if (user.role !== "admin")
    return (
      <PageMessage
        title="当前账号没有管理员权限"
        description="如需访问，请联系现有管理员。"
      />
    );

  const run: RunAction = async (action, success = "操作成功") => {
    setError("");
    setNotice("");
    try {
      await action();
      if (success) setNotice(success);
    } catch (value) {
      setError((value as { message?: string }).message ?? "操作失败");
    }
  };

  const selectTab = (nextTab: AdminTab) => {
    setTab(nextTab);
    const url = new URL(window.location.href);
    if (nextTab === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", nextTab);
    window.history.replaceState({}, "", url);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const counts: Partial<Record<AdminTab, number>> = {
    submissions: submissions.filter((item) => item.status === "pending").length,
    reports: reports.filter((item) => item.status === "open").length,
    messages: messages.filter((item) => item.status === "open").length,
  };

  return (
    <AdminLayout
      activeTab={tab}
      onTabChange={selectTab}
      counts={counts}
      loading={loading}
      onRefresh={() => void loadAll()}
      error={error}
      notice={notice}
    >
      {loading && users.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div
              key={item}
              className="h-36 animate-pulse rounded-3xl bg-white shadow-sm"
            />
          ))}
        </div>
      ) : (
        <>
          {tab === "overview" && (
            <OverviewSection
              user={user}
              users={users}
              submissions={submissions}
              reports={reports}
              messages={messages}
              posts={posts}
              auditLogs={auditLogs}
              run={run}
              onNavigate={selectTab}
            />
          )}
          {tab === "announcements" && (
            <AnnouncementsSection
              items={announcements}
              setItems={setAnnouncements}
              run={run}
            />
          )}
          {tab === "submissions" && (
            <SubmissionsSection
              items={submissions}
              setItems={setSubmissions}
              run={run}
            />
          )}
          {tab === "reports" && (
            <ReportsSection items={reports} setItems={setReports} run={run} />
          )}
          {tab === "messages" && (
            <MessagesSection
              items={messages}
              setItems={setMessages}
              run={run}
            />
          )}
          {tab === "users" && (
            <UsersSection
              currentUserId={user.id}
              items={users}
              setItems={setUsers}
              run={run}
            />
          )}
          {tab === "cohorts" && (
            <CohortsSection items={cohorts} setItems={setCohorts} run={run} />
          )}
          {tab === "admins" && <AdminsSection setUsers={setUsers} run={run} />}
          {tab === "audit" && <AuditSection items={auditLogs} />}
          {tab === "forum" && (
            <ForumSection
              posts={posts}
              setPosts={setPosts}
              comments={comments}
              setComments={setComments}
              run={run}
            />
          )}
        </>
      )}
    </AdminLayout>
  );
}

function PageMessage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 pt-20">
      <div className="max-w-md rounded-3xl border border-slate-100 bg-white p-8 text-center shadow-sm">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#0067D1]">
          <LockKeyhole className="h-6 w-6" />
        </span>
        <h1 className="mt-5 text-xl font-extrabold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">{description}</p>
      </div>
    </main>
  );
}

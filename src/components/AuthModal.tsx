import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Eye, EyeOff, User, Mail, Lock, GraduationCap, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { authAPI } from "../lib/api";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: "login" | "register";
}

type Gender = "male" | "female" | "other" | "undisclosed";

const inputClass =
  "w-full pl-12 pr-4 py-3.5 rounded-xl border-2 border-slate-200 bg-white text-base focus:outline-none focus:border-[#0067D1] focus:ring-2 focus:ring-[#0067D1]/20 transition-all";

export default function AuthModal({ isOpen, onClose, defaultTab = "login" }: AuthModalProps) {
  const { login, register } = useAuth();
  const [tab, setTab] = useState<"login" | "register">(defaultTab);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetPassword, setResetPassword] = useState("");

  const [registerStep, setRegisterStep] = useState<1 | 2>(1);
  const [regEmail, setRegEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [enrollmentYear, setEnrollmentYear] = useState("");
  const [directorName, setDirectorName] = useState("");
  const [registrationTicket, setRegistrationTicket] = useState("");
  const [regNickname, setRegNickname] = useState("");
  const [regRealName, setRegRealName] = useState("");
  const [regGender, setRegGender] = useState<Gender>("undisclosed");
  const [regPassword, setRegPassword] = useState("");

  useEffect(() => {
    if (isOpen) setTab(defaultTab);
  }, [isOpen, defaultTab]);

  const resetForm = () => {
    setError("");
    setMessage("");
    setLoginEmail("");
    setLoginPassword("");
    setForgotPassword(false);
    setResetEmail("");
    setResetCode("");
    setResetPassword("");
    setRegisterStep(1);
    setRegEmail("");
    setEmailCode("");
    setEnrollmentYear("");
    setDirectorName("");
    setRegistrationTicket("");
    setRegNickname("");
    setRegRealName("");
    setRegGender("undisclosed");
    setRegPassword("");
    setShowPassword(false);
  };

  const getErrorMessage = (value: unknown, fallback: string) => {
    const apiError = value as { message?: string };
    return apiError?.message ?? fallback;
  };

  const handleTabSwitch = (nextTab: "login" | "register") => {
    setTab(nextTab);
    setError("");
    setMessage("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!loginEmail.trim() || !loginPassword) return setError("请填写完整信息");
    setLoading(true);
    const result = await login(loginEmail.trim(), loginPassword);
    setLoading(false);
    result.success ? handleClose() : setError(result.message);
  };

  const handleSendResetCode = async () => {
    setError(""); setMessage(""); setLoading(true);
    try {
      const result = await authAPI.sendPasswordResetCode(resetEmail.trim());
      setMessage(result.message);
    } catch (value) {
      setError(getErrorMessage(value, "验证码发送失败"));
    } finally { setLoading(false); }
  };

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault(); setError(""); setMessage("");
    if (!/^\d{6}$/.test(resetCode) || resetPassword.length < 8) return setError("请输入 6 位验证码和至少 8 位新密码");
    setLoading(true);
    try {
      const result = await authAPI.resetPassword(resetEmail.trim(), resetCode, resetPassword);
      setMessage(result.message);
      setForgotPassword(false);
      setLoginEmail(resetEmail.trim());
    } catch (value) {
      setError(getErrorMessage(value, "密码重置失败"));
    } finally { setLoading(false); }
  };

  const handleSendCode = async () => {
    setError("");
    setMessage("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      setError("请输入有效的邮箱地址");
      return;
    }
    setLoading(true);
    try {
      const result = await authAPI.sendEmailCode(regEmail.trim());
      setMessage(result.message);
    } catch (value) {
      setError(getErrorMessage(value, "验证码发送失败"));
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    const year = Number(enrollmentYear);
    if (!regEmail.trim() || !/^\d{6}$/.test(emailCode) || !year || !directorName.trim()) {
      setError("请填写邮箱、6 位验证码、入学年份和段长姓名");
      return;
    }
    setLoading(true);
    try {
      const result = await authAPI.verifyRegistration({
        email: regEmail.trim(),
        code: emailCode,
        enrollmentYear: year,
        directorName: directorName.trim(),
      });
      setRegistrationTicket(result.registrationTicket);
      setRegisterStep(2);
      setMessage("身份核验成功，请完善账号资料");
    } catch (value) {
      setError(getErrorMessage(value, "身份核验失败"));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!regNickname.trim() || !regRealName.trim() || regPassword.length < 8) {
      setError("请填写昵称、真实姓名和至少 8 位密码");
      return;
    }
    setLoading(true);
    const result = await register({
      username: regNickname.trim(),
      nickname: regNickname.trim(),
      email: regEmail.trim(),
      password: regPassword,
      realName: regRealName.trim(),
      gender: regGender,
      enrollmentYear: Number(enrollmentYear),
      registrationTicket,
    });
    setLoading(false);
    result.success ? handleClose() : setError(result.message);
  };

  const statusMessages = (
    <>
      {error && <p className="text-red-500 text-sm font-medium text-center bg-red-50 py-2 px-4 rounded-xl">{error}</p>}
      {message && <p className="text-emerald-700 text-sm font-medium text-center bg-emerald-50 py-2 px-4 rounded-xl">{message}</p>}
    </>
  );

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 flex items-center justify-center" style={{ zIndex: 9999 }}>
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleClose}
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }} transition={{ duration: 0.25 }}
          className="relative bg-white rounded-3xl shadow-2xl overflow-hidden"
          style={{ width: 460, maxWidth: "calc(100vw - 32px)", maxHeight: "calc(100vh - 32px)" }}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0067D1] to-cyan-500" />
          <button onClick={handleClose} className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all">
            <X className="w-5 h-5" />
          </button>
          <div className="overflow-y-auto" style={{ padding: "32px 36px 36px", maxHeight: "calc(100vh - 40px)" }}>
            <div className="flex rounded-2xl bg-[#F5F5F5] p-1 mb-8">
              {(["login", "register"] as const).map((item) => (
                <button key={item} onClick={() => handleTabSwitch(item)} className={`flex-1 py-2.5 rounded-xl text-base font-bold transition-all ${tab === item ? "bg-white text-[#0067D1] shadow-sm" : "text-[#A8A8A8] hover:text-slate-600"}`}>
                  {item === "login" ? "登录" : "注册"}
                </button>
              ))}
            </div>

            {tab === "login" && !forgotPassword && (
              <motion.form initial={{ opacity: 0 }} animate={{ opacity: 1 }} onSubmit={handleLogin} className="flex flex-col gap-4">
                <Field icon={<Mail />} type="email" placeholder="邮箱地址" value={loginEmail} onChange={setLoginEmail} />
                <PasswordField value={loginPassword} onChange={setLoginPassword} show={showPassword} toggle={() => setShowPassword(!showPassword)} />
                {statusMessages}
                <SubmitButton loading={loading} label="登录" loadingLabel="登录中..." />
                <button type="button" onClick={() => { setForgotPassword(true); setResetEmail(loginEmail); setError(""); setMessage(""); }} className="text-sm text-[#0067D1]">忘记密码？</button>
              </motion.form>
            )}

            {tab === "login" && forgotPassword && (
              <motion.form initial={{ opacity: 0 }} animate={{ opacity: 1 }} onSubmit={handleResetPassword} className="flex flex-col gap-4">
                <div className="text-center"><p className="font-bold text-slate-800">重置密码</p><p className="mt-1 text-xs text-slate-500">验证码将发送到注册邮箱</p></div>
                <Field icon={<Mail />} type="email" placeholder="注册邮箱" value={resetEmail} onChange={setResetEmail} />
                <div className="flex gap-2">
                  <Field icon={<ShieldCheck />} placeholder="6 位验证码" value={resetCode} onChange={setResetCode} maxLength={6} />
                  <button type="button" disabled={loading || !resetEmail.trim()} onClick={handleSendResetCode} className="shrink-0 rounded-xl bg-slate-100 px-4 text-sm font-bold text-[#0067D1] disabled:text-slate-400">发送验证码</button>
                </div>
                <PasswordField value={resetPassword} onChange={setResetPassword} show={showPassword} toggle={() => setShowPassword(!showPassword)} placeholder="新密码（至少 8 位）" />
                {statusMessages}
                <SubmitButton loading={loading} label="重置密码" loadingLabel="提交中..." />
                <button type="button" onClick={() => { setForgotPassword(false); setError(""); setMessage(""); }} className="text-sm text-slate-500">返回登录</button>
              </motion.form>
            )}

            {tab === "register" && registerStep === 1 && (
              <motion.form initial={{ opacity: 0 }} animate={{ opacity: 1 }} onSubmit={handleVerify} className="flex flex-col gap-4">
                <div className="text-center mb-1">
                  <p className="font-bold text-slate-800">第一步：验证注册资格</p>
                  <p className="text-xs text-slate-500 mt-1">邮箱与段长信息仅用于身份核验</p>
                </div>
                <Field icon={<Mail />} type="email" placeholder="邮箱地址" value={regEmail} onChange={setRegEmail} />
                <div className="flex gap-2">
                  <Field icon={<ShieldCheck />} placeholder="6 位邮箱验证码" value={emailCode} onChange={setEmailCode} maxLength={6} />
                  <button type="button" disabled={loading} onClick={handleSendCode} className="shrink-0 px-4 rounded-xl bg-slate-100 text-[#0067D1] font-bold text-sm disabled:text-slate-400">发送验证码</button>
                </div>
                <Field icon={<GraduationCap />} type="number" placeholder="高中入学年份，如 2023" value={enrollmentYear} onChange={setEnrollmentYear} />
                <Field icon={<User />} placeholder="该入学年份对应的段长姓名" value={directorName} onChange={setDirectorName} />
                {statusMessages}
                <SubmitButton loading={loading} label="核验身份" loadingLabel="核验中..." />
              </motion.form>
            )}

            {tab === "register" && registerStep === 2 && (
              <motion.form initial={{ opacity: 0 }} animate={{ opacity: 1 }} onSubmit={handleRegister} className="flex flex-col gap-4">
                <div className="text-center mb-1">
                  <p className="font-bold text-slate-800">第二步：创建账号</p>
                  <p className="text-xs text-slate-500 mt-1">真实姓名仅管理员可见，论坛对普通用户匿名</p>
                </div>
                <Field icon={<User />} placeholder="论坛昵称（至少 2 个字符）" value={regNickname} onChange={setRegNickname} />
                <Field icon={<User />} placeholder="真实姓名" value={regRealName} onChange={setRegRealName} />
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <select value={regGender} onChange={(event) => setRegGender(event.target.value as Gender)} className={`${inputClass} appearance-none`}>
                    <option value="undisclosed">不公开性别</option>
                    <option value="male">男</option>
                    <option value="female">女</option>
                    <option value="other">其他</option>
                  </select>
                </div>
                <PasswordField value={regPassword} onChange={setRegPassword} show={showPassword} toggle={() => setShowPassword(!showPassword)} placeholder="密码（至少 8 位）" />
                {statusMessages}
                <SubmitButton loading={loading} label="完成注册" loadingLabel="注册中..." />
                <button type="button" onClick={() => { setRegisterStep(1); setRegistrationTicket(""); setMessage(""); }} className="text-sm text-slate-500 hover:text-[#0067D1]">返回重新核验</button>
              </motion.form>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

function Field({ icon, value, onChange, ...props }: {
  icon: React.ReactElement;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder: string;
  maxLength?: number;
}) {
  return (
    <div className="relative flex-1">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 [&>svg]:w-5 [&>svg]:h-5">{icon}</span>
      <input {...props} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} />
    </div>
  );
}

function PasswordField({ value, onChange, show, toggle, placeholder = "密码" }: {
  value: string;
  onChange: (value: string) => void;
  show: boolean;
  toggle: () => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
      <input type={show ? "text" : "password"} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} className={`${inputClass} pr-12`} />
      <button type="button" onClick={toggle} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
        {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
      </button>
    </div>
  );
}

function SubmitButton({ loading, label, loadingLabel }: { loading: boolean; label: string; loadingLabel: string }) {
  return (
    <motion.button type="submit" disabled={loading} whileHover={!loading ? { scale: 1.02 } : {}} whileTap={!loading ? { scale: 0.98 } : {}} className="w-full py-3.5 rounded-xl text-white text-base font-bold" style={{ background: loading ? "#A8A8A8" : "linear-gradient(135deg, #0067D1 0%, #0052a8 100%)" }}>
      {loading ? loadingLabel : label}
    </motion.button>
  );
}

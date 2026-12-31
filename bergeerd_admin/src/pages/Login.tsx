import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../auth";
import { HttpError } from "../api";
import { Button, Field, IconButton, Notice, inputCls } from "../components/ui";
import logo from "../assets/logo-red.webp";

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(
        err instanceof HttpError && err.status === 401
          ? "نام کاربری یا رمز عبور اشتباه است."
          : "اتصال به سرور برقرار نشد. دوباره تلاش کنید.",
      );
      setBusy(false);
    }
  }

  return (
    <div className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-brand px-4 py-10">
      <div className="halftone absolute -end-24 -top-24 -z-10 h-96 w-96 rotate-12 rounded-full text-white/25" />
      <div className="halftone absolute -bottom-32 -start-20 -z-10 h-[28rem] w-[28rem] -rotate-6 rounded-full text-black/20" />

      <div className="w-full max-w-sm rounded-[2rem] bg-white p-6 pt-8 shadow-lift sm:p-8">
        <div className="mb-7 text-center">
          <img src={logo} alt="برگِرد" className="mx-auto h-32 w-auto" />
          <h1 className="mt-4 font-display text-4xl leading-none text-brand">برگِرد</h1>
          <p className="mt-2 text-sm text-muted">وارد شوید تا منو را مدیریت کنید</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <Field label="نام کاربری">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              dir="ltr"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              className={inputCls()}
            />
          </Field>
          <div className="relative">
            <Field label="رمز عبور">
              <input
                type={visible ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                dir="ltr"
                autoComplete="current-password"
                className={`${inputCls()} pr-12`}
              />
            </Field>
            <IconButton
              label={visible ? "پنهان کردن رمز" : "نمایش رمز"}
              onClick={() => setVisible(!visible)}
              className="absolute bottom-0.5 right-0.5"
            >
              {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </IconButton>
          </div>
          {error && <Notice>{error}</Notice>}
          <Button type="submit" busy={busy} className="h-12 w-full text-base">
            ورود
          </Button>
        </form>
      </div>
    </div>
  );
}

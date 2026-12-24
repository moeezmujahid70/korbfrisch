"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { type AdminFailure, adminSend } from "@/lib/admin/client";
import { Failure } from "./failure";
import { FIELD } from "./ui";

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations("admin.login");
  const [password, setPassword] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<AdminFailure | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setFailure(null);
    const result = await adminSend("POST", "/login", { password });
    if (result.ok) {
      // A full load, so nothing from before the login stays in the browser's memory.
      window.location.assign(next);
      return;
    }
    setSending(false);
    setFailure(result);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <label htmlFor="password" className="mb-1 block font-bold">
          {t("password")}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={FIELD}
        />
      </div>
      <Failure failure={failure} />
      <button type="submit" disabled={sending} className="btn bg-aubergine text-white">
        {sending ? t("sending") : t("submit")}
      </button>
    </form>
  );
}

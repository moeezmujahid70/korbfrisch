"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { type AdminFailure, adminSend } from "@/lib/admin/client";
import { Failure } from "./failure";
import { FIELD } from "./ui";

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations("admin.login");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<AdminFailure | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read from the field itself, so a password filled in while the page loads is not missed.
    const password = new FormData(event.currentTarget).get("password");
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
    // "post" keeps the password out of the address if the form is sent before the page is ready.
    <form method="post" onSubmit={submit} className="flex flex-col gap-4">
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

"use client";

import Link from "next/link";
import { useActionState, type ComponentProps } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { signIn, signUp } from "./actions";
import { ActionState } from "@/lib/auth/middleware";
import { AuthHeader } from "./auth-header";
import { useTranslations } from "next-intl";
import { PASSWORD_MAX_INPUT_LENGTH } from "@/lib/auth/password-policy";

const inputClassName =
  "appearance-none rounded-sm relative block w-full px-3 py-2 border border-gray-300 dark:border-input placeholder-gray-500 dark:placeholder:text-muted-foreground text-gray-900 dark:text-foreground focus:outline-none focus:ring-orange-500 focus:border-orange-500 focus:z-10 sm:text-sm";

function LoginField({
  id,
  label,
  ...inputProps
}: { id: string; label: string } & ComponentProps<typeof Input>) {
  return (
    <div>
      <Label
        htmlFor={id}
        className="block text-sm font-medium text-gray-700 dark:text-foreground"
      >
        {label}
      </Label>
      <div className="mt-1">
        <Input id={id} name={id} className={inputClassName} {...inputProps} />
      </div>
    </div>
  );
}

function SubmitButton({ pending, mode }: { pending: boolean; mode: "signin" | "signup" }) {
  const t = useTranslations("Login");
  return (
    <Button
      type="submit"
      className="w-full flex justify-center items-center py-2 px-4 border border-transparent rounded-sm shadow-sm text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500"
      disabled={pending}
    >
      {pending ? (
        <>
          <Loader2 className="animate-spin mr-2 h-4 w-4" />
          {t("loading")}
        </>
      ) : mode === "signin" ? (
        t("signIn")
      ) : (
        t("signUp")
      )}
    </Button>
  );
}

function ModeSwitch({
  mode,
  redirect,
  priceId,
}: {
  mode: "signin" | "signup";
  redirect: string | null;
  priceId: string | null;
}) {
  const t = useTranslations("Login");
  return (
    <div className="mt-6">
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-300 dark:border-border" />
        </div>
        <div className="relative flex justify-center text-sm">
          <span className="px-2 bg-gray-50 dark:bg-background text-gray-500 dark:text-muted-foreground">
            {mode === "signin" ? t("newUser") : t("existingUser")}
          </span>
        </div>
      </div>

      <div className="mt-6">
        <Link
          href={`${mode === "signin" ? "/sign-up" : "/sign-in"}${
            redirect ? `?redirect=${redirect}` : ""
          }${priceId ? `&priceId=${priceId}` : ""}`}
          className="w-full flex justify-center py-2 px-4 border border-gray-300 dark:border-border rounded-sm shadow-sm text-sm font-medium text-gray-700 dark:text-foreground bg-white dark:bg-card hover:bg-gray-50 dark:hover:bg-accent focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500"
        >
          {mode === "signin" ? t("createAccount") : t("existingAccount")}
        </Link>
      </div>
    </div>
  );
}

function FormMessages({ state }: { state: ActionState }) {
  return (
    <>
      {state?.error && (
        <div className="text-red-500 text-sm">{state.error}</div>
      )}
      {state?.success && (
        <div className="text-green-600 text-sm" role="status">{state.success}</div>
      )}
    </>
  );
}

function LoginForm({
  mode,
  state,
  formAction,
  pending,
  hidden,
}: {
  mode: "signin" | "signup";
  state: ActionState;
  formAction: (formData: FormData) => void;
  pending: boolean;
  hidden: { redirect: string | null; priceId: string | null; inviteId: string | null };
}) {
  const t = useTranslations("Login");
  return (
    <form className="space-y-6" action={formAction}>
      <input type="hidden" name="redirect" value={hidden.redirect || ""} />
      <input type="hidden" name="priceId" value={hidden.priceId || ""} />
      <input type="hidden" name="inviteId" value={hidden.inviteId || ""} />
      <LoginField
        id="email"
        label={t("email")}
        type="email"
        autoComplete="email"
        defaultValue={state.email}
        required
        maxLength={255}
        placeholder={t("emailPlaceholder")}
      />

      {mode === "signin" && (
        <LoginField
          id="password"
          label={t("password")}
          type="password"
          autoComplete="current-password"
          required
          minLength={8}
          maxLength={PASSWORD_MAX_INPUT_LENGTH}
          placeholder={t("passwordPlaceholder")}
        />
      )}

      <FormMessages state={state} />

      <div>
        <SubmitButton pending={pending} mode={mode} />
      </div>
    </form>
  );
}

export function Login({ mode = "signin" }: { mode?: "signin" | "signup" }) {
  const t = useTranslations("Login");
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect");
  const priceId = searchParams.get("priceId");
  const inviteId = searchParams.get("inviteId");
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    mode === "signin" ? signIn : signUp,
    { error: "" },
  );

  return (
    <div className="min-h-[100dvh] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 bg-gray-50 dark:bg-background">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <AuthHeader />
        <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900 dark:text-foreground">
          {mode === "signin" ? t("signInTitle") : t("signUpTitle")}
        </h2>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <LoginForm
          mode={mode}
          state={state}
          formAction={formAction}
          pending={pending}
          hidden={{ redirect, priceId, inviteId }}
        />
        <ModeSwitch mode={mode} redirect={redirect} priceId={priceId} />
      </div>
    </div>
  );
}

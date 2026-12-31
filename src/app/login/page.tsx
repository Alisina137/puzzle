"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signIn, useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { safeReturnPath } from "@/lib/studio-navigation";
import { PublicLayout } from "@/components/layout/PublicLayout";

const loginSchema = z.object({
  email: z.string().trim().max(254).email("Please enter a valid email address"),
  password: z.string().min(1, "Enter your password").max(256),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const {status}=useSession();
  const returnPath=()=>safeReturnPath(new URLSearchParams(window.location.search).get("callbackUrl"),window.location.origin);
  useEffect(()=>{if(status==="authenticated")router.replace(returnPath());},[status,router]);
  const [hydrated,setHydrated]=useState(false);
  useEffect(()=>{setHydrated(true)},[]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await signIn("credentials", {
        email: data.email,
        password: data.password,
        redirect: false,
        callbackUrl: returnPath(),
      });

      if (!result?.ok || result.error) {
        setError(result?.status===429 ? "Too many sign-in attempts. Retry in one minute." : result?.error==="CredentialsSignin" ? "Invalid email or password" : "Sign-in temporarily unavailable. Please retry.");
        setIsLoading(false);
        return;
      }

      router.replace(returnPath());
    } catch (error) {
      setError("Something went wrong. Please try again.");
      setIsLoading(false);
    }
  };

  return (
    <PublicLayout>
      <div className="w-full max-w-md mx-auto">
        <div className="studio-panel p-5 sm:p-8">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-gray-800">Welcome Back</h1>
            <p className="text-gray-500 mt-2">
              Sign in to manage your puzzle books
            </p>
          </div>

          {error && (
            <div role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
              {error}
            </div>
          )}

          <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <input
                type="email" maxLength={254} aria-invalid={!!errors.email} aria-describedby={errors.email?"login-email-error":undefined} autoComplete="email" id="login-email"
                {...register("email")}
                className="studio-field"
                placeholder="you@example.com"
                disabled={isLoading||!hydrated}
              />
              {errors.email && (
                <p id="login-email-error" className="text-red-500 text-sm mt-1">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-password" className="block text-sm font-medium text-gray-700">
                  Password
                </label>
                
              </div>
              <input
                type={showPassword ? "text" : "password"} aria-invalid={!!errors.password} aria-describedby={errors.password?"login-password-error":undefined} maxLength={256}
                {...register("password")}
                className="studio-field"
                placeholder="Enter your password" autoComplete="current-password" id="login-password"
                disabled={isLoading||!hydrated}
              />
              <button type="button" onClick={() => setShowPassword(v => !v)} aria-pressed={showPassword} className="mt-1 min-h-11 text-sm text-indigo-700">{showPassword ? "Hide password" : "Show password"}</button>
              {errors.password && (
                <p id="login-password-error" className="text-red-500 text-sm mt-1">
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading||!hydrated}
              className="studio-primary w-full flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            Don't have an account?{" "}
            <Link
              href="/register"
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

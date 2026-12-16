
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/hooks/use-toast";
import { ArrowRight, Briefcase, Building2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import * as authApi from "@/lib/auth-api";
import { cn } from "@/lib/utils";
import type { UserType } from "@vayura/api-contracts/common";
import { getAuthErrorPresentation } from "@/lib/auth-errors";
import { AuthSplitLayout } from "@/components/auth-split-layout";
import {
  PASSWORD_REQUIREMENTS,
  businessNameSchema,
  fullNameSchema,
  strongPasswordSchema,
  workEmailSchema,
} from "@/lib/form-validation";

const signupSchema = z.object({
  fullName: fullNameSchema,
  email: workEmailSchema,
  password: strongPasswordSchema,
  companyName: businessNameSchema("Company name"),
});

function RequiredMark() {
  return (
    <span className="ml-0.5 text-destructive" aria-hidden>
      *
    </span>
  );
}

export default function Signup() {
  const [, setLocation] = useLocation();
  const [isLoading, setIsLoading] = useState(false);

  const accountParam =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("account")
      : null;

  const [accountType, setAccountType] = useState<Exclude<UserType, "verifier">>(
    accountParam === "sme" ? "sme" : "consultant",
  );

  const form = useForm<z.input<typeof signupSchema>, unknown, z.output<typeof signupSchema>>({
    resolver: zodResolver(signupSchema),
    mode: "onTouched",
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      companyName: "",
    },
  });

  async function onSubmit(values: z.output<typeof signupSchema>) {
    setIsLoading(true);

    try {
      await authApi.register(
        values.email.trim(),
        values.password,
        accountType,
        values.fullName.trim(),
      );

      try {
        sessionStorage.setItem("vayura_signup_email", values.email.trim());
        sessionStorage.setItem(
          "vayura_signup_company",
          values.companyName.trim(),
        );
      } catch {
        // Ignore session storage errors.
      }

      setLocation("/verify-email");
    } catch (error) {
      const { title, description, emailFieldMessage } =
        getAuthErrorPresentation(error, "signup");

      if (emailFieldMessage) {
        form.setError("email", {
          type: "server",
          message: emailFieldMessage,
        });
      }

      toast({
        variant: "destructive",
        title,
        description,
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthSplitLayout>
      <div className="mb-8">
        <BrandLogo className="h-9" />
      </div>

      <h2 className="text-3xl font-semibold tracking-tight text-foreground">
        Create your account
      </h2>

      <p className="mt-2 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-primary hover:text-primary/90"
        >
          Sign in
        </Link>
      </p>

      <div className="mt-6 grid grid-cols-2 gap-2 p-1 bg-muted rounded-lg">
        <button
          type="button"
          onClick={() => setAccountType("consultant")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            accountType === "consultant"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
          data-testid="signup-toggle-consultant"
        >
          <Briefcase className="w-3.5 h-3.5" />
          Consultant
        </button>

        <button
          type="button"
          onClick={() => setAccountType("sme")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            accountType === "sme"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
          data-testid="signup-toggle-sme"
        >
          <Building2 className="w-3.5 h-3.5" />
          Business
        </button>
      </div>

      <p className="mt-2 text-xs text-muted-foreground text-center" data-testid="signup-account-hint">
        {accountType === "consultant"
          ? "Consulting team — manage your full client portfolio"
          : "Business — run carbon accounting and reports for your organisation"}
      </p>

      <p className="mt-4 text-xs text-muted-foreground">
        Fields marked <span className="text-destructive">*</span> are required.
      </p>

      <div className="mt-3">
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-5"
          >
            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Full name
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="Your full name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Work email
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="name@company.com"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="companyName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {accountType === "consultant"
                      ? "Consulting firm name"
                      : "Organisation name"}
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        accountType === "consultant"
                          ? "Your firm name"
                          : "Your company name"
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Password
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" {...field} />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">{PASSWORD_REQUIREMENTS}</p>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              className="w-full mt-2"
              disabled={isLoading}
            >
              {isLoading ? "Creating account..." : "Start 14-day free trial"}
              {!isLoading && <ArrowRight className="ml-2 w-4 h-4" />}
            </Button>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">
                  or
                </span>
              </div>
            </div>

            <Button variant="outline" className="w-full" asChild>
              <Link href="/login">Sign in to your account</Link>
            </Button>
          </form>
        </Form>
      </div>
    </AuthSplitLayout>
  );
}

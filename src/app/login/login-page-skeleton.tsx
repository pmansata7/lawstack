import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginShell } from "@/app/login/login-shell";

/** Placeholder matching the sign-in card to limit layout shift while the client chunk loads. */
export function LoginPageSkeleton() {
  return (
    <LoginShell>
      <Card className="surface-card-lg relative w-full max-w-md border-0 p-0">
        <CardHeader className="px-5 pt-7 pb-2 text-center sm:px-7 sm:pt-8">
          <div className="mx-auto mb-4 h-6.5 w-28 animate-pulse rounded-md bg-tint" />
          <CardTitle className="text-[21px] font-semibold tracking-[-0.025em] sm:text-[22px]">
            Sign in to Lawstack
          </CardTitle>
          <CardDescription className="text-[14px]">
            Enter your credentials to access your matters
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 px-5 py-5 sm:px-7">
          <div className="space-y-2">
            <div className="h-4 w-12 animate-pulse rounded bg-tint" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-tint" />
          </div>
          <div className="space-y-2">
            <div className="h-4 w-16 animate-pulse rounded bg-tint" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-tint" />
          </div>
        </CardContent>
        <CardFooter className="flex flex-col gap-3.5 rounded-b-3xl bg-transparent px-5 pt-1 pb-7 sm:px-7 sm:pb-8">
          <div className="h-11 w-full animate-pulse rounded-xl bg-tint sm:h-10" />
          <div className="h-3 w-6 self-center animate-pulse rounded bg-tint" />
          <div className="h-11 w-full animate-pulse rounded-xl bg-tint sm:h-10" />
        </CardFooter>
      </Card>
    </LoginShell>
  );
}
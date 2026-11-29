import { Card, CardContent } from "@/components/ui/card";

/**
 * Login, register, password reset, email verification: one centered card. Pages render their
 * own heading and form inside it.
 */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 items-center justify-center bg-muted/30 px-4 py-12 sm:py-20">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col gap-6">{children}</CardContent>
      </Card>
    </div>
  );
}

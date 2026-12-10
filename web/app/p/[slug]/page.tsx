import { Suspense } from "react";
import { ProfileView } from "./profile-view";

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/10 border-t-accent" />
        </main>
      }
    >
      <ProfileView />
    </Suspense>
  );
}

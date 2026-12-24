import { useState } from "react";

import DatingGovernmentIdVerificationPanel from "@/components/DatingGovernmentIdVerificationPanel";
import DatingPhotoVerificationPanel from "@/components/DatingPhotoVerificationPanel";
import { Button } from "@/components/ui/button";

type ReviewType = "photo" | "government-id";

export default function DatingVerificationAdminPanel() {
  const [reviewType, setReviewType] = useState<ReviewType>("photo");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <Button
          type="button"
          size="sm"
          variant={reviewType === "photo" ? "default" : "outline"}
          onClick={() => setReviewType("photo")}
        >
          Photo review
        </Button>
        <Button
          type="button"
          size="sm"
          variant={reviewType === "government-id" ? "default" : "outline"}
          onClick={() => setReviewType("government-id")}
        >
          Government ID
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        {reviewType === "photo" ? (
          <DatingPhotoVerificationPanel />
        ) : (
          <DatingGovernmentIdVerificationPanel />
        )}
      </div>
    </div>
  );
}

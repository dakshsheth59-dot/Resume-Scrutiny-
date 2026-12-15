import { useState } from "react";
import { AppShell } from "./components/AppShell.js";
import { AssessmentDetailView } from "./components/AssessmentDetailView.js";
import { HomeView } from "./components/HomeView.js";
import { NewAssessmentView } from "./components/NewAssessmentView.js";
import type { View } from "./lib/types.js";

export function App() {
  const [view, setView] = useState<View>({ name: "home" });

  return (
    <AppShell view={view} onNavigate={setView}>
      {view.name === "home" ? <HomeView onNavigate={setView} /> : null}
      {view.name === "new" ? <NewAssessmentView onNavigate={setView} /> : null}
      {view.name === "assessment" ? (
        <AssessmentDetailView
          assessmentId={view.assessmentId}
          initialTab={view.tab}
          onNavigate={setView}
        />
      ) : null}
    </AppShell>
  );
}

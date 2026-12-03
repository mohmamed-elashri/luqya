import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

function Router() {
  return (
    <Switch>
      <Route path="/404" component={NotFound} />
      <Route path="/" component={Home} />
      <Route path="/welcome" component={Home} />
      <Route path="/login" component={Home} />
      <Route path="/register" component={Home} />
      <Route path="/lost" component={Home} />
      <Route path="/found" component={Home} />
      <Route path="/matching" component={Home} />
      <Route path="/search" component={Home} />
      <Route path="/claims" component={Home} />
      <Route path="/notifications" component={Home} />
      <Route path="/my-reports" component={Home} />
      <Route path="/map" component={Home} />
      <Route path="/analytics" component={Home} />
      <Route path="/algorithms" component={Home} />
      <Route path="/admin" component={Home} />
      <Route path="/settings" component={Home} />
      <Route path="/new/:kind" component={Home} />
      <Route path="/reports/:id" component={Home} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light" switchable>
        <TooltipProvider>
          <Toaster position="top-center" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;

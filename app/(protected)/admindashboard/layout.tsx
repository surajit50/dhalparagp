import Header from "@/components/protectedComponent/Header";
import UnifiedSidebar from "@/components/protectedComponent/unified-sidebar";
import "react-datepicker/dist/react-datepicker.css";

interface ProtectedLayoutProps {
  children: React.ReactNode;
}

export default function ProtectedLayout({ children }: ProtectedLayoutProps) {
  return (
    <div className="min-h-screen bg-muted/30 flex print:block print:bg-white">
      {/* Sidebar */}
      <UnifiedSidebar role="admin" />

      {/* Content Area */}
      <div className="flex flex-col flex-1 lg:ml-72 print:ml-0">
        {/* Header */}
        <header className="sticky top-0 z-40 bg-background border-b print:hidden">
          <Header />
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto print:overflow-visible">
          <div className="mx-auto px-4 sm:px-6 lg:px-8 py-6 print:p-0">
            {/* Page Content */}
            <div className="space-y-6 print:space-y-0">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}

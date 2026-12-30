import { Skeleton } from "@/components/ui/skeleton";

const BAR = "bg-[#EEF2F2]";

const TABLE_ROWS = [
  { col1: "w-36", col2: "w-20", col3: "w-24", col4: "w-32", badge: "w-16" },
  { col1: "w-44", col2: "w-16", col3: "w-20", col4: "w-28", badge: "w-20" },
  { col1: "w-32", col2: "w-24", col3: "w-24", col4: "w-36", badge: "w-16" },
  { col1: "w-40", col2: "w-20", col3: "w-16", col4: "w-24", badge: "w-16" },
  { col1: "w-28", col2: "w-20", col3: "w-24", col4: "w-32", badge: "w-20" },
] as const;

export function TablePageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat halaman"
      className="space-y-4"
    >
      {/* Header card */}
      <div className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <Skeleton className={`h-6 w-28 rounded-md ${BAR}`} />
            <Skeleton className={`h-4 w-72 max-w-full rounded-md ${BAR}`} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className={`h-9 w-32 rounded-full ${BAR}`} />
            <Skeleton className={`h-9 w-24 rounded-full ${BAR}`} />
          </div>
        </div>
      </div>

      {/* Table card */}
      <div className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex items-center justify-between gap-4 border-b border-[#DCE4E3] pb-3">
          <Skeleton className={`h-3.5 w-20 rounded-md ${BAR}`} />
          <Skeleton className={`hidden sm:block h-3.5 w-16 rounded-md ${BAR}`} />
          <Skeleton className={`hidden md:block h-3.5 w-24 rounded-md ${BAR}`} />
          <Skeleton className={`hidden lg:block h-3.5 w-24 rounded-md ${BAR}`} />
          <Skeleton className={`h-3.5 w-14 rounded-md ${BAR}`} />
          <span className="w-16" aria-hidden="true" />
        </div>

        <div className="divide-y divide-[#DCE4E3]">
          {TABLE_ROWS.map((row, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 py-3.5"
            >
              <Skeleton className={`h-4 ${row.col1} rounded-md ${BAR}`} />
              <Skeleton
                className={`hidden sm:block h-4 ${row.col2} rounded-md ${BAR}`}
              />
              <Skeleton
                className={`hidden md:block h-4 ${row.col3} rounded-md ${BAR}`}
              />
              <Skeleton
                className={`hidden lg:block h-3 ${row.col4} rounded-full ${BAR}`}
              />
              <Skeleton className={`h-5 ${row.badge} rounded-md ${BAR}`} />
              <Skeleton className={`h-8 w-16 shrink-0 rounded-full ${BAR}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat detail"
      className="flex flex-col gap-5"
    >
      {/* Full-width header card */}
      <div className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5 space-y-2.5">
        <Skeleton className={`h-5 w-24 rounded-md ${BAR}`} />
        <Skeleton className={`h-6 w-64 max-w-full rounded-md ${BAR}`} />
        <Skeleton className={`h-4 w-96 max-w-full rounded-md ${BAR}`} />
      </div>

      {/* 2-column content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 rounded-2xl border border-[#DCE4E3] bg-white p-6 space-y-5">
          <Skeleton className={`h-5 w-48 rounded-md ${BAR}`} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[0, 1].map((card) => (
              <div
                key={card}
                className="rounded-xl border border-[#DCE4E3] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className={`h-4 w-28 rounded-md ${BAR}`} />
                  <Skeleton className={`h-5 w-20 rounded-md ${BAR}`} />
                </div>
                <Skeleton className={`h-7 w-32 rounded-md ${BAR}`} />
                <div className="space-y-1.5 pt-1">
                  <Skeleton className={`h-3.5 w-full rounded-md ${BAR}`} />
                  <Skeleton className={`h-3.5 w-4/5 rounded-md ${BAR}`} />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <Skeleton className={`h-4 w-64 max-w-full rounded-md ${BAR}`} />
            <Skeleton className={`h-9 w-40 rounded-full ${BAR}`} />
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-[#DCE4E3] bg-white p-6 space-y-4">
          <Skeleton className={`h-4 w-40 rounded-md ${BAR}`} />
          <div className="space-y-3.5">
            {[0, 1, 2, 3].map((step) => (
              <div key={step} className="flex items-start gap-3">
                <Skeleton className={`mt-0.5 size-5 shrink-0 rounded-full ${BAR}`} />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className={`h-3.5 w-36 rounded-md ${BAR}`} />
                  <Skeleton className={`h-3 w-28 rounded-md ${BAR}`} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function IntegrationPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat integrasi"
      className="flex flex-col gap-5"
    >
      {/* Header card */}
      <div className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className={`h-6 w-40 rounded-md ${BAR}`} />
            <Skeleton className={`h-4 w-72 max-w-full rounded-md ${BAR}`} />
          </div>
          <Skeleton className={`h-9 w-36 rounded-full ${BAR}`} />
        </div>
      </div>

      {/* 2 equal side-by-side cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCE4E3] bg-white p-6"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className={`h-5 w-32 rounded-md ${BAR}`} />
                <Skeleton className={`h-5 w-24 rounded-md ${BAR}`} />
              </div>
              <Skeleton className={`h-4 w-full rounded-md ${BAR}`} />
              <Skeleton className={`h-3.5 w-2/3 rounded-md ${BAR}`} />
            </div>
            <Skeleton className={`h-8 w-36 rounded-full ${BAR}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuthPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat halaman akun"
      className="min-h-screen bg-white flex flex-col lg:grid lg:grid-cols-12"
    >
      {/* Left column: centered narrow form skeleton */}
      <div className="flex flex-col flex-1 bg-white lg:col-span-5">
        <div className="flex-1 flex flex-col justify-center w-full max-w-[380px] mx-auto px-6 py-10">
          <div className="flex flex-col items-center space-y-3">
            <Skeleton className={`size-10 rounded-xl ${BAR}`} />
            <Skeleton className={`h-7 w-44 rounded-lg ${BAR}`} />
            <Skeleton className={`h-4 w-60 rounded-md ${BAR}`} />
          </div>

          <div className="mt-7 space-y-4">
            <div className="space-y-1.5">
              <Skeleton className={`h-3.5 w-14 rounded-md ${BAR}`} />
              <Skeleton className={`h-11 w-full rounded-xl ${BAR}`} />
            </div>
            <div className="space-y-1.5">
              <Skeleton className={`h-3.5 w-20 rounded-md ${BAR}`} />
              <Skeleton className={`h-11 w-full rounded-xl ${BAR}`} />
            </div>
            <Skeleton className={`h-11 w-full rounded-full ${BAR}`} />
          </div>

          <div className="mt-6 flex justify-center">
            <Skeleton className={`h-4 w-44 rounded-md ${BAR}`} />
          </div>
        </div>
      </div>

      {/* Right column: rounded-3xl card skeleton */}
      <div className="hidden lg:flex lg:col-span-7 p-4 lg:p-6 bg-white">
        <Skeleton className={`w-full min-h-[640px] rounded-3xl ${BAR}`} />
      </div>
    </div>
  );
}

export function DashboardPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat dashboard"
      className="space-y-5"
    >
      {/* Header card */}
      <div className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <Skeleton className={`h-6 w-44 rounded-md ${BAR}`} />
            <Skeleton className={`h-4 w-72 max-w-full rounded-md ${BAR}`} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className={`h-9 w-36 rounded-full ${BAR}`} />
            <Skeleton className={`h-9 w-28 rounded-full ${BAR}`} />
          </div>
        </div>
      </div>

      {/* 4 KPI stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((card) => (
          <div
            key={card}
            className="rounded-2xl border border-[#DCE4E3] bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <Skeleton className={`h-3.5 w-24 rounded-md ${BAR}`} />
              <Skeleton className={`size-8 rounded-full ${BAR}`} />
            </div>
            <Skeleton className={`h-7 w-28 rounded-md ${BAR}`} />
            <Skeleton className={`h-3.5 w-36 rounded-md ${BAR}`} />
          </div>
        ))}
      </div>

      {/* 8:4 chart / list row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl border border-[#DCE4E3] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5">
              <Skeleton className={`h-5 w-44 rounded-md ${BAR}`} />
              <Skeleton className={`h-3.5 w-60 max-w-full rounded-md ${BAR}`} />
            </div>
            <Skeleton className={`h-7 w-24 rounded-full ${BAR}`} />
          </div>
          <Skeleton className={`h-56 w-full rounded-xl ${BAR}`} />
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-[#DCE4E3] bg-white p-6 space-y-4">
          <Skeleton className={`h-5 w-36 rounded-md ${BAR}`} />
          <div className="space-y-3">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-3 py-1"
              >
                <div className="space-y-1.5 flex-1">
                  <Skeleton className={`h-4 w-32 rounded-md ${BAR}`} />
                  <Skeleton className={`h-3 w-24 rounded-md ${BAR}`} />
                </div>
                <Skeleton className={`h-6 w-16 rounded-md ${BAR}`} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6:6 bottom row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {[0, 1].map((panel) => (
          <div
            key={panel}
            className="lg:col-span-6 rounded-2xl border border-[#DCE4E3] bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <Skeleton className={`h-5 w-40 rounded-md ${BAR}`} />
              <Skeleton className={`h-4 w-20 rounded-md ${BAR}`} />
            </div>
            <div className="divide-y divide-[#DCE4E3]">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className={`h-4 w-44 max-w-full rounded-md ${BAR}`} />
                    <Skeleton className={`h-3 w-28 rounded-md ${BAR}`} />
                  </div>
                  <Skeleton className={`h-6 w-20 rounded-md ${BAR}`} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

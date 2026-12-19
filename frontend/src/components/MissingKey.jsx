export default function MissingKey() {
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="max-w-md rounded-2xl border border-line bg-card p-6 text-[14px]">
        <h1 className="mb-2 text-[15px] font-medium">Clerk key missing</h1>
        <p className="text-fg2">
          Create <code className="font-mono text-[13px] text-fg">frontend/.env</code> from <code className="font-mono text-[13px] text-fg">.env.example</code>, set <code className="font-mono text-[13px] text-fg">VITE_CLERK_PUBLISHABLE_KEY</code>, then restart <code className="font-mono text-[13px] text-fg">npm run dev</code>.
        </p>
      </div>
    </div>
  )
}

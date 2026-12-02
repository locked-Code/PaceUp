const VIDEOS = [
  {
    src: "/docs/videos/full-app.mp4",
    title: "The entire application",
    description: "A full tour of planning, projects, tasks, review, team work and billing.",
    duration: "7 min 04 s",
  },
  {
    src: "/docs/videos/free-plan.mp4",
    title: "Free plan and upgrade",
    description: "What the Free plan includes, the 7-day trial, and how an upgrade is paid for and activated.",
    duration: "2 min 39 s",
  },
  {
    src: "/docs/videos/organization.mp4",
    title: "Organization plan",
    description: "Seats, storage, AI, supervisors, joining by code and distribution.",
    duration: "3 min 54 s",
  },
];

export function DocsVideos() {
  return (
    <div className="mt-3 grid gap-4 md:grid-cols-2">
      {VIDEOS.map((video) => (
        <figure key={video.src} className="overflow-hidden rounded-lg border border-border bg-card">
          <video controls preload="metadata" className="aspect-video w-full bg-black" src={video.src}>
            Your browser does not support embedded video. Open <a href={video.src}>the walkthrough</a>.
          </video>
          <figcaption className="p-3">
            <p className="text-[12px] font-semibold">{video.title}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{video.description}</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{video.duration}</p>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
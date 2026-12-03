// The wrappers are client components ('use client' inside), so this page can stay a Server Component. The
// interactive part (state, events) lives in a client component.
import { Profile } from './profile';

export default function Page() {
  return <Profile />;
}

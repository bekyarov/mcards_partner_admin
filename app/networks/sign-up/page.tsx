import { notFound } from 'next/navigation';

export default function B2BSignupPage() {
  // Legacy global Agency acquisition paths cannot safely select one tenant in
  // a multi-Agency runtime. Agency application pages are served only through
  // an explicit platform route claim or verified custom hostname.
  notFound();
}

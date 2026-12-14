// The Privacy Policy (design 2026-12-13 §4.1). It describes what the site keeps at launch; it is
// updated when premium arrives. The facts behind it are in the design's §3 and the plan's Task 1 notes.
import Link from "next/link";
import { ContactEmail, LegalPage, LegalSection, LINK, SITE_OWNER } from "@/components/legal-page";

export const metadata = {
  title: "Privacy Policy",
  description: "What Visa Sponsor Jobs UK keeps about you when you sign in, and why.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="14 December 2026">
      <p className="leading-relaxed">
        {SITE_OWNER} runs this website. This page explains what we keep about you and why. Questions? Email <ContactEmail />.
      </p>

      <LegalSection title="What we keep">
        <p>You don&rsquo;t need an account to browse jobs. If you sign in with Google, we keep:</p>
        <ul>
          <li>your name, email address and profile picture, as Google shares them;</li>
          <li>your Google account ID, which links your Google sign-in to your account here;</li>
          <li>when you created your account and when you last signed in;</li>
          <li>for each device you&rsquo;re signed in on, its IP address and browser.</li>
        </ul>
        <p>
          That&rsquo;s all. We use no analytics or advertising trackers, and we never see your CV or applications: you apply on the
          employer&rsquo;s own site.
        </p>
      </LegalSection>

      <LegalSection title="Why we keep it">
        <ul>
          <li>Your name, email address, profile picture and account ID: to give you the account you asked for.</li>
          <li>The IP address and browser: to keep your account secure.</li>
        </ul>
        <p>The AI that helps us label jobs reads only employers&rsquo; job ads, never anything about you.</p>
      </LegalSection>

      <LegalSection title="Who handles it for us">
        <ul>
          <li>Google, when you sign in. Your profile picture is shown from Google&rsquo;s servers.</li>
          <li>Supabase, which stores our data in Ireland.</li>
          <li>
            Vercel, which hosts the website and is based in the USA. It is certified under the UK Extension to the EU&ndash;US Data
            Privacy Framework, and its data processing terms include the UK&rsquo;s international data transfer addendum.
          </li>
        </ul>
        <p>We don&rsquo;t sell your data or share it with anyone else.</p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <ul>
          <li>Your account details: until you delete your account.</li>
          <li>The IP address and browser for a device: until you sign out on it, or delete your account.</li>
          <li>
            Supabase&rsquo;s service logs, which include IP addresses: 7 days. Vercel&rsquo;s logs: for a short time, as set by{" "}
            <a href="https://vercel.com/docs/logs/runtime" className={LINK}>
              Vercel
            </a>
            .
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          You can ask for a copy of your data, or ask us to correct it, delete it, limit how we use it or stop using it. You can also ask
          for it in a form you can take elsewhere. Email <ContactEmail /> from the address you sign in with, and we&rsquo;ll reply within
          one month.
        </p>
        <p>To delete your account, email us. We&rsquo;ll delete it and everything linked to it.</p>
      </LegalSection>

      <LegalSection title="Complaints">
        <p>
          If you&rsquo;re unhappy with how we&rsquo;ve handled your data, please tell us first. You can also complain to the Information
          Commissioner&rsquo;s Office at{" "}
          <a href="https://ico.org.uk" className={LINK}>
            ico.org.uk
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>We use only the cookies that keep you signed in. They&rsquo;re strictly necessary, so we don&rsquo;t ask for consent.</p>
      </LegalSection>

      <LegalSection title="Our Telegram channel">
        <p>We keep nothing about the people who follow our Telegram channel. Telegram&rsquo;s own privacy policy applies there.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          We&rsquo;ll update this page when we add new features, such as paid ones. The date at the top shows when it last changed. Our{" "}
          <Link href="/terms" className={LINK}>
            Terms of Service
          </Link>{" "}
          cover how you can use the site.
        </p>
      </LegalSection>
    </LegalPage>
  );
}

// The Terms of Service (design 2026-12-13 §4.2). Built around the founder's main worry: someone
// applying for a job because of a wrong sponsorship label. Fair wording, not sweeping disclaimers (§2).
import Link from "next/link";
import { ContactEmail, LegalPage, LegalSection, LINK, SITE_OWNER } from "@/components/legal-page";

export const metadata = {
  title: "Terms of Service",
  description: "The terms for using Visa Sponsor Jobs UK, and what its sponsorship labels can and can't tell you.",
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="14 December 2026">
      <p className="leading-relaxed">
        {SITE_OWNER} runs this website. By using it, you agree to these terms. Questions? Email <ContactEmail />.
      </p>

      <LegalSection title="What the site does">
        <p>
          We list jobs from UK employers that hold a Home Office sponsor licence, taken from their own careers pages, NHS Jobs and Teaching
          Vacancies. Each job has a label showing whether its ad offers visa sponsorship.
        </p>
      </LegalSection>

      <LegalSection title="Labels are a guide">
        <p>
          We label each job by reading the employer&rsquo;s ad, with automatic rules and an AI check. A label is a guide, and it can be
          wrong: ads can be unclear, and employers change their plans. Only the employer decides whether to sponsor you, so confirm with
          them before you rely on a label.
        </p>
        <p>
          This site is not immigration advice. For visa questions, use{" "}
          <a href="https://www.gov.uk/browse/visas-immigration" className={LINK}>
            GOV.UK
          </a>{" "}
          or a{" "}
          <a href="https://www.gov.uk/find-an-immigration-adviser" className={LINK}>
            regulated immigration adviser
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="The jobs belong to the employers">
        <p>
          We show key facts and a short quote from each ad, and link to the original. We can&rsquo;t promise that a job is still open,
          that its ad is accurate, or that the employer still holds its sponsor licence. We check the Home Office register every day.
        </p>
      </LegalSection>

      <LegalSection title="Our responsibility">
        <p>
          We work to keep the labels accurate, but we aren&rsquo;t responsible for decisions you make based on them, or for what employers
          do. Nothing in these terms limits our responsibility where the law doesn&rsquo;t allow it to be limited.
        </p>
      </LegalSection>

      <LegalSection title="Tell us about a wrong label">
        <p>
          If you think a label is wrong, email <ContactEmail /> with the job&rsquo;s link, and we&rsquo;ll check it.
        </p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>
          You sign in with your Google account. We may close an account that misuses the site. You can ask us to delete yours at any time:
          our{" "}
          <Link href="/privacy" className={LINK}>
            Privacy Policy
          </Link>{" "}
          explains how.
        </p>
      </LegalSection>

      <LegalSection title="Paid features">
        <p>The site is free. If we add paid features, they&rsquo;ll come with their own terms.</p>
      </LegalSection>

      <LegalSection title="Law">
        <p>These terms are governed by the law of England and Wales.</p>
      </LegalSection>
    </LegalPage>
  );
}

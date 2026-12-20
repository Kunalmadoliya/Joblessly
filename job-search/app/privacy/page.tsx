import type { Metadata } from "next";
import { LegalPage, SUPPORT_EMAIL } from "@/components/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: `${SITE.url}/privacy` } };

export default function Page() {
  return (
    <LegalPage title="Privacy policy" updated="20 December 2026">
      <section>
        <p>
          Joblessly (&ldquo;we&rdquo;) helps job seekers find the HR emails and phone numbers companies publish, write emails, and send them from their own Gmail.
          This policy explains what we collect, why, and the choices you have. Questions: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </section>

      <section>
        <h2>What we collect</h2>
        <ul>
          <li><strong>Account:</strong> your name, email address and profile picture from Google sign-in.</li>
          <li><strong>Profile and resume:</strong> the details you enter or that we read from the resume you upload (for example headline, skills, city, phone), and the resume file.</li>
          <li><strong>Your work in the app:</strong> companies you save, notes, call logs, reminders, and the emails you write and send through Joblessly.</li>
          <li><strong>Payments:</strong> handled by Razorpay. We receive the payment status and plan, never your card or bank details.</li>
        </ul>
      </section>

      <section>
        <h2>Gmail data</h2>
        <p>If you connect Gmail, you choose what to allow:</p>
        <ul>
          <li><strong>Send email</strong> (gmail.send): to send the emails you approve, from your own address. We send only when you press Send or approve an email, plus at most one short follow-up per company if you turned that on.</li>
          <li><strong>Read and label mail</strong> (gmail.modify), only if you turn on inbox sorting: to find replies to the emails you sent through Joblessly, detect bounces, read job alerts from the job portals you pick, and add labels. We never delete your mail.</li>
        </ul>
        <p>From your mailbox we keep only what these features need:</p>
        <ul>
          <li>For mail we sort: the sender, subject and Gmail&rsquo;s one-line preview.</li>
          <li>For replies to your Joblessly emails: a label (such as &ldquo;interested&rdquo; or &ldquo;not hiring&rdquo;), a short summary, and any date, phone or link it mentions.</li>
          <li>For job alerts: the job fields only (role, company, location, pay, experience, job link).</li>
        </ul>
        <p>
          Full message bodies are read only while processing and are not stored. We never download or store attachments. To decide what a message is,
          its text may be sent to OpenAI once for processing; it is not used to train their models.
        </p>
        <p>
          <strong>Limited Use.</strong> Joblessly&rsquo;s use and transfer of information received from Google APIs adheres to the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including the
          Limited Use requirements. We use Gmail data only to provide the features you turned on. We do not sell it, use it for advertising, or use it to train AI
          models, and no person reads it unless you ask us to for support, it is needed for security, or the law requires it. Nothing read from your Gmail is ever
          added to the shared company directory.
        </p>
      </section>

      <section>
        <h2>The shared company directory</h2>
        <p>
          When you search a company, its public details (name, website, a short description, and HR mailboxes or phone numbers listed on its own website) are saved
          so one search serves everyone, and may appear in a directory for paying users. We never share who you are, your notes, your emails, your outcomes, or
          anything from your Gmail. Counts like &ldquo;added by 5 job seekers&rdquo; appear only when at least 3 people contributed. Companies can ask us to remove
          their contacts at any time.
        </p>
      </section>

      <section>
        <h2>Who processes data for us</h2>
        <ul>
          <li>Google (sign-in and Gmail), OpenAI (writing drafts, reading resumes, sorting mail), ImageKit (resume file storage), Neon (database), a Redis cache, Inngest (background jobs), Tavily (public web search for company contacts), Razorpay (payments), and our hosting provider.</li>
        </ul>
        <p>Each receives only what it needs to do its job. We do not sell personal data.</p>
      </section>

      <section>
        <h2>Your choices</h2>
        <ul>
          <li>Disconnect Gmail in Settings: we revoke our access at Google and delete the mail data we kept.</li>
          <li>Edit or clear your profile, resume and saved memories in Profile.</li>
          <li>Delete your account in Settings: your data is removed from our systems.</li>
          <li>You can also remove access any time at <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.</li>
        </ul>
      </section>

      <section>
        <h2>Security and retention</h2>
        <p>
          Data is sent over HTTPS and Google tokens are stored encrypted. We keep your data while your account is active and delete it when you delete your account
          or disconnect the feature it belongs to. Rejected or unreadable uploads are deleted right away.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>If this policy changes in a meaningful way, we will update the date above and tell you in the app.</p>
      </section>
    </LegalPage>
  );
}

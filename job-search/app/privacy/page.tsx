import type { Metadata } from "next";
import { LegalPage, SUPPORT_EMAIL } from "@/components/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: `${SITE.url}/privacy` } };

export default function Page() {
  return (
    <LegalPage title="Privacy policy" updated="27 December 2026">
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
        <p>
          If you connect Gmail, we ask Google for one Gmail permission: <strong>send email on your behalf</strong> (gmail.send). We use it only to send the emails you
          write or edit in Joblessly, from your own address, when you press Send or approve them. If you choose to attach your resume, we attach that file.
        </p>
        <ul>
          <li>We cannot read, search, change or delete the mail in your Gmail account.</li>
          <li>We keep a copy of each email you write in Joblessly, with the address it went to, when it was sent, and the message and thread ids Gmail gives us, so you can see it in the app.</li>
          <li>Google gives us access tokens so we can send for you. We store them encrypted.</li>
          <li>Nothing from your Gmail account is sent to OpenAI or any other AI provider. Drafts are written from your Joblessly profile, including your name, and the company&rsquo;s public details.</li>
        </ul>
        <p>
          Earlier versions of Joblessly offered inbox sorting to people who also allowed us to read their mail. That feature is off and we no longer read any mailbox.
          The sender, subject, one-line preview and reply summary kept from that time are deleted when you disconnect Gmail or delete your account.
        </p>
        <p>
          <strong>Limited Use.</strong> Joblessly&rsquo;s use and transfer of information received from Google APIs adheres to the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including the
          Limited Use requirements. We use this data only to send the emails you approve and show them to you. We do not sell it, use it for advertising, or use it to train AI
          models, and no person reads it unless you ask us to for support, it is needed for security, or the law requires it. Nothing read from your Gmail is ever
          added to the shared company directory.
        </p>
      </section>

      <section>
        <h2>Job alerts you forward to us</h2>
        <p>
          If you use Job Alert Autopilot, you get a private Joblessly address and can set your mail to forward job alerts to it. We read only alerts from the job
          portals you pick, using OpenAI where needed, and keep the job details (role, company, location, pay, experience and job link). The forwarded email itself is
          deleted within about two days. This does not use Google&rsquo;s APIs.
        </p>
      </section>

      <section>
        <h2>The shared company directory</h2>
        <p>
          When you search a company, its public details (name, website, a short description, and HR mailboxes or phone numbers listed on its own website) are saved
          so one search serves everyone. We never share who you are, your notes, your emails, your outcomes, or
          anything from your Gmail. Counts like &ldquo;added by 5 job seekers&rdquo; appear only when at least 3 people contributed. Companies can ask us to remove
          their contacts at any time.
        </p>
      </section>

      <section>
        <h2>Who processes data for us</h2>
        <ul>
          <li>Google (sign-in and Gmail), OpenAI (writing drafts, reading resumes and forwarded job alerts), ImageKit (resume file storage), Neon (database), a Redis cache, Inngest (background jobs), Tavily (public web search for company contacts), Razorpay (payments), and our hosting provider.</li>
        </ul>
        <p>Each receives only what it needs to do its job. We do not sell personal data.</p>
      </section>

      <section>
        <h2>Your choices</h2>
        <ul>
          <li>Disconnect Gmail in Settings: we revoke our access at Google. You can also delete your drafts and sent emails from Joblessly.</li>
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

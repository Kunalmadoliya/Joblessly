import { LegalPage, SUPPORT_EMAIL } from "@/components/legal-page";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { pageMeta } from "@/lib/page-meta";
import { SITE } from "@/lib/site";

export const metadata = pageMeta({
  path: "/terms",
  title: "Terms of service",
  description: "The rules for using Joblessly: your account, the emails you send, passes and payments.",
});

export default function Page() {
  return (
    <LegalPage title="Terms of service" updated="1 January 2027">
      <section>
        <p>
          These terms apply when you use Joblessly at {SITE.url.replace(/^https?:\/\//, "")}. By using it you agree to them. Questions:{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </section>

      <section>
        <h2>What Joblessly does</h2>
        <p>
          Joblessly finds company contact details that are public on the web, helps you write emails, sends the emails you approve from your own Gmail, and tracks your calls
          and follow-ups. We do not guarantee that any contact is correct or that any company will reply or hire you.
        </p>
      </section>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>You sign in with Google, or with an email address and password. Keep your sign-in details safe: you are responsible for activity on your account.</li>
          <li>You must be at least 18 years old.</li>
          <li>The information in your profile and resume must be true. AI-written drafts are suggestions and can contain mistakes: read them before sending.</li>
        </ul>
      </section>

      <section>
        <h2>Fair use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>send spam, bulk unsolicited mail, or anything misleading, abusive or illegal;</li>
          <li>email people who asked not to be contacted, or get around the daily and hourly sending limits;</li>
          <li>scrape, resell or republish the company directory, or use contacts for anything other than your own job search;</li>
          <li>try to break, overload or reverse-engineer the service.</li>
        </ul>
        <p>Sending limits exist to protect your Gmail account. We may suspend accounts that break these rules.</p>
      </section>

      <section>
        <h2>Plans and payments</h2>
        <ul>
          <li>The Free plan&rsquo;s credits are given once. Paid plans are 30-day passes paid through Razorpay and do not renew automatically.</li>
          <li>Unused credits do not roll over to the next pass. A credit used for work that fails is given back.</li>
          <li>If something went wrong with a payment, write to us and we will look into it.</li>
        </ul>
      </section>

      <section>
        <h2>Your content and Gmail</h2>
        <p>
          You own your profile, resume and emails. You let us process them only to run the features you use. Connecting Gmail is optional and lets Joblessly send
          the emails you approve. {INBOX_ACCESS ? "It reads your mail only if you also allow inbox access." : "It cannot read your mailbox."} You must also follow Google&rsquo;s rules for your Gmail account. How we handle Gmail and other data is described in our{" "}
          <a href="/privacy">Privacy policy</a>.
        </p>
      </section>

      <section>
        <h2>Ending</h2>
        <p>You can disconnect Gmail or delete your account at any time in the app. Deleting your account also ends any plan you have, and it can&rsquo;t be undone. We may
          end the service with reasonable notice.</p>
      </section>

      <section>
        <h2>Liability</h2>
        <p>
          Joblessly is provided &ldquo;as is&rdquo;. To the extent the law allows, we are not liable for indirect losses, and our total liability is limited to what you
          paid us in the last 30 days. These terms are governed by the laws of India.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>If these terms change in a meaningful way, we will update the date above and tell you by email or in the app.</p>
      </section>
    </LegalPage>
  );
}

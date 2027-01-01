import Link from "next/link";
import { GuidePage, Pairs, Template } from "@/components/landing/guide";
import { GUIDES, guidePath } from "@/lib/guides";
import { guideMeta } from "@/lib/page-meta";

const guide = GUIDES.coldEmail;
export const metadata = guideMeta(guide);

export default function Page() {
  return (
    <GuidePage
      guide={guide}
      answer="Keep it under 120 words. Say which role you want, one thing you have done that fits it, and why you chose this company. Attach your resume as a PDF and end with one simple question. Write to one person at a time."
      sections={[
        ["parts", "The five parts"],
        ["subject", "Subject lines"],
        ["template-fresher", "Template: no open job"],
        ["template-opening", "Template: an open job"],
        ["template-internship", "Template: internship"],
        ["template-startup", "Template: small startup"],
        ["fix", "A weak email, fixed"],
        ["checklist", "Before you press send"],
      ]}
    >
      <p>A cold email is an email to someone who doesn’t know you. HR people read many of them on a phone, between other work. Yours has a few seconds to answer two questions: what role is this for, and is it worth opening the resume?</p>

      <h2 id="parts">The five parts of a good email</h2>
      <ol>
        <li><strong>A subject with the role in it.</strong> It should make sense without opening the email.</li>
        <li><strong>Who you are, in one line.</strong> Your degree, year and the role you want.</li>
        <li><strong>One piece of proof.</strong> A project, an internship or a result, with a link. One strong example is better than a list of ten skills.</li>
        <li><strong>Why this company.</strong> One true detail that you couldn’t paste into another email.</li>
        <li><strong>One question.</strong> “Are you hiring freshers for this role?” is easy to answer.</li>
      </ol>

      <h2 id="subject">Subject lines</h2>
      <Pairs
        labels
        head={["Instead of", "Write"]}
        rows={[
          ["Job application", "Frontend developer, 2026 graduate, Pune"],
          ["Resume", "Resume for data analyst role (job ID 4821)"],
          ["Urgent!! Need job", "Fresher accountant, can join in two weeks"],
          ["Hello sir/madam", "Summer internship in marketing, May to July"],
        ]}
      />

      <h2 id="template-fresher">Template 1: no open job listed</h2>
      <p>Use this when you like a company but can’t see a suitable post.</p>
      <Template title="Fresher, no open job" subject="[Role], [year] graduate, [city]">{`Hi [Name],

I'm a [year] [degree] graduate looking for a [role] job.

I recently built [project], which [what it does, in a few words]: [link].

I'm writing to [company] because [one true detail about its work].

Are you hiring freshers for this role, now or in the next few months? My resume is attached.

Regards,
[Your name]
[Phone number]`}</Template>

      <h2 id="template-opening">Template 2: a job that is open</h2>
      <p>Apply through the official link first. Then send this, so a person knows your name.</p>
      <Template title="Open job" subject="Application for [role] (job ID [number])">{`Hi [Name],

I applied for the [role] position on [website] today.

The post asks for [one skill from the post]. I used it in [project or internship], where I [what you did and what came of it]: [link].

My resume is attached. Would you be the right person for this role, or should I write to someone else?

Regards,
[Your name]
[Phone number]`}</Template>

      <h2 id="template-internship">Template 3: an internship</h2>
      <p>Give your dates. HR can’t plan an internship without them.</p>
      <Template title="Internship" subject="[Field] internship, [start month] to [end month]">{`Hi [Name],

I'm in my [year] of [degree] at [college]. I'm looking for a [field] internship from [start date] to [end date].

In the last few months I've [one thing you learned or made]: [link].

I'd like to work on [a kind of work the company does]. Do you take interns for this? My resume is attached.

Regards,
[Your name]
[Phone number]`}</Template>

      <h2 id="template-startup">Template 4: the founder of a small startup</h2>
      <p>A company of ten people has no HR team, so write to a founder. Show that you have used the product.</p>
      <Template title="Startup founder" subject="A small idea for [product], and a question">{`Hi [Name],

I tried [product] this week. [One thing you liked]. I also noticed [one small problem or idea].

I'm a [role] and a [year] graduate. Here is something I made: [link].

Would you be open to a short call about working together, even on a small paid task?

Regards,
[Your name]
[Phone number]`}</Template>

      <h2 id="fix">A weak email, fixed</h2>
      <p>This is the kind of email many freshers send:</p>
      <Template title="Before" copy={false}>{`Respected Sir/Madam, I am a hardworking and dedicated individual seeking a challenging position in your esteemed organisation where I can utilise my skills. Kindly find my resume attached and do the needful.`}</Template>
      <p>It could go to any company, for any job. There is no role, no proof and no question. Here is the same person, clearer:</p>
      <Template title="After" copy={false}>{`Hi Meera,

I'm a 2026 B.Com graduate looking for a junior accountant job in Jaipur.

During my internship at a small CA firm, I prepared GST returns for 12 clients. I saw that your firm also works with local shops.

Are you hiring freshers this quarter? My resume is attached, and I can join in two weeks.

Regards,
Arjun`}</Template>

      <h2 id="checklist">Before you press send</h2>
      <ul>
        <li>The person’s name and the company’s name are right. Check them twice if you reused an old email.</li>
        <li>No [brackets] are left.</li>
        <li>The resume is attached, as a PDF named like <code>Arjun-Mehta-Accountant.pdf</code>.</li>
        <li>Every link opens without a login.</li>
        <li>You’re sending to one person, not to 50 people in CC.</li>
      </ul>
      <p>Five emails written for five companies will usually do more for you than fifty copies of the same one. They’re also less likely to end up in spam.</p>
      <p>Need the address? See <Link href={guidePath(GUIDES.findEmail)}>how to find a company’s HR email</Link>. Already sent it? Here’s <Link href={guidePath(GUIDES.followUp)}>when to follow up</Link>.</p>
    </GuidePage>
  );
}

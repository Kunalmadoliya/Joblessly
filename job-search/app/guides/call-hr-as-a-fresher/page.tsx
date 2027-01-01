import Link from "next/link";
import { GuidePage, Pairs, ScamNote, Template } from "@/components/landing/guide";
import { GUIDES, guidePath } from "@/lib/guides";
import { guideMeta } from "@/lib/page-meta";

const guide = GUIDES.callHr;
export const metadata = guideMeta(guide);

export default function Page() {
  return (
    <GuidePage
      guide={guide}
      answer="Call the company’s office number in working hours. Say your name, the role you want and one reason you fit it. Then ask one question: who should I send my resume to? Keep it under a minute, and send the email the same day."
      sections={[
        ["before", "Before you call"],
        ["number", "Which number to call"],
        ["when", "When to call"],
        ["scripts", "Scripts in English"],
        ["hindi", "Script in Hindi"],
        ["replies", "What to say back"],
        ["no-answer", "If nobody picks up"],
        ["after", "After the call"],
      ]}
    >
      <p>Calling feels harder than applying online. It is also rarer, so a polite call can get you a name and an email address that a form never will. You are not asking for a job on the phone. You are asking where to send your resume.</p>

      <h2 id="before">Before you call</h2>
      <p>Spend five minutes on this. Keep it open in front of you.</p>
      <ul>
        <li>The role you want, in two or three words. “Any job” is hard to help with.</li>
        <li>One line on what the company does.</li>
        <li>One thing you have done that fits the role: a project, an internship or a course with real work in it.</li>
        <li>Your resume, in case they ask about it.</li>
        <li>A pen, to write down names and email addresses.</li>
      </ul>

      <h2 id="number">Which number to call</h2>
      <p>Use a number the company publishes. Check its contact page, its job posts and its Google Maps listing. For a company with many offices, the one in your city is a good start.</p>
      <p>Don’t call someone’s personal mobile number from a forwarded list. It annoys people, and you have no good answer when they ask where you got it.</p>

      <h2 id="when">When to call</h2>
      <p>We suggest Tuesday to Friday, late morning or mid-afternoon. Monday mornings are busy, and so is the time around lunch. If the job post says “no calls please”, don’t call. Send an email.</p>

      <h2 id="scripts">Scripts in English</h2>
      <h3>When reception picks up</h3>
      <Template title="Script for reception">{`Hello, good morning. My name is [your name].

I'm calling about a [role] position. Could you please connect me to the HR team, or tell me the right email address for my resume?

Thank you. May I know your name, please?`}</Template>
      <h3>When HR picks up</h3>
      <Template title="Script for HR">{`Hello, my name is [your name]. Is this a good time for one minute?

I'm a [year] [degree] graduate, and I'm looking for a [role] job. I recently [one thing you built or did].

Are you hiring freshers for this role right now? If yes, where should I send my resume?`}</Template>
      <p>Ask “Is this a good time?” and mean it. If they say no, ask when you can call back, and call at that time.</p>
      <h3>When you have already applied</h3>
      <Template title="Script after applying">{`Hello, my name is [your name]. I applied for the [role] position on [date].

I'm calling to check that my application reached you. Is there anything else you need from me?`}</Template>

      <h2 id="hindi">Script in Hindi</h2>
      <p>If the other person speaks Hindi or your local language, switch to it. Being clear matters more than perfect English.</p>
      <Template title="Script in Hindi">{`Namaste, mera naam [your name] hai. Kya aapse ek minute baat ho sakti hai?

Maine [degree] kiya hai aur mujhe [role] ki job ke liye apply karna hai. Kya aapki company mein abhi freshers ki hiring chal rahi hai?

Resume bhejne ke liye sahi email ID bata dijiye, please.`}</Template>

      <h2 id="replies">What they may say, and what to say back</h2>
      <p>Most calls end in one of these ways. Read the answers aloud once or twice, so they sound like you.</p>
      <Pairs
        labels
        head={["They say", "You say"]}
        rows={[
          ["“Just email your resume.”", "“Sure. Which email should I use? And may I have your name, so I can mention this call?”"],
          ["“We’re not hiring now.”", "“I understand. When do you usually hire freshers? May I send my resume for then?”"],
          ["“Apply on our website.”", "“I will. Is there a job ID or a team name I should mention?”"],
          ["“Do you have experience?”", "“Not in a full-time job. But I have built [project], and I can send you the link.”"],
          ["“What salary do you expect?”", "“I’d like to understand the role first. What is the usual range for a fresher here?”"],
          ["“Where did you get this number?”", "“It’s on the contact page of your website.”"],
        ]}
      />

      <h2 id="no-answer">If nobody picks up</h2>
      <p>Try two more times, on different days and at different hours. After that, send an email. Don’t call again and again in one day.</p>

      <h2 id="after">After the call</h2>
      <p>Write down the person’s name, the date and what they told you. Then send your resume the same day, while they still remember you.</p>
      <Template title="Email after the call" subject="Resume for [role], as discussed today">{`Hi [Name],

Thank you for speaking with me today. As you asked, I've attached my resume for the [role] position.

I'm a [year] [degree] graduate. I recently [one thing you built or did]: [link].

I'm free for a call on any weekday. My number is [your number].

Regards,
[Your name]`}</Template>
      <p>No reply after four or five working days? <Link href={guidePath(GUIDES.followUp)}>Send one short follow-up</Link>.</p>

      <h3>If you feel nervous</h3>
      <p>Read your first line from paper. Nobody can see it. Start with a few companies you care less about, so the calls that matter aren’t your first ones. The worst likely answer is “no”, and then you know to move on.</p>
      <ScamNote />
    </GuidePage>
  );
}

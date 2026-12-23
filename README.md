<img align='left' src="https://user-images.githubusercontent.com/17935770/167260199-2edfda2a-475a-4cb7-8aa9-c787de97ba2b.png" alt="logo" width="150"/>

<div align='center'>

# Lettra

</div>

> [Lettra](https://lettra.vercel.app) is a cover letter editor for when you're applying to a lot of jobs. Link the words that change each time, like the company or the role. Change one and every copy changes with it.

## Features

- Linked words are called Wordiables. Link a word once and every copy of it in the letter is linked.
- Rename a Wordiable from any copy. The rest change as you type.
- If the last company's name is still in there somewhere, Lettra points it out before you send it.
- Every Wordiable gets its own color, in ROYGBIV order.
- Your letter is saved in your browser, so it's there when you come back.

<div align='center'>

## Demo

This is the 2022 version.

![Demo](https://user-images.githubusercontent.com/17935770/197898033-69f35357-39a8-46b8-8565-831e77966407.gif)

 </div>

## Installation

You can visit [Lettra's website](https://lettra.vercel.app) or clone the repo. You'll need [Node 22](https://nodejs.org) and the npm that comes with it.

1. Clone the repo and install the dependencies.

   ```bash
   git clone https://github.com/andrewvallejo/lettra.git
   cd lettra
   npm ci
   ```

2. Run the development environment to start the server.

   ```bash
   npm run dev
   ```

3. Once started, visit [localhost:3000](http://localhost:3000) on your browser.

### Checks

```bash
npm run check
npm run lint
npm run build
```

The tests run in Chromium. Install it once, then run them. They build and serve the app on their own.

```bash
npx playwright install chromium
npm test
```

## Usage

1. Paste your cover letter.
2. Tap a word that changes with each job, then tap **Link**. On a computer, double-click the word.
3. Tap any copy of it, type the new word and press **Done**.
4. Copy the letter and send it.

Say your letter starts like this:

> I'm applying for the frontend job at Flamingo.

Link `Flamingo`, change it to `OmniBark`, and every Flamingo in the letter is now OmniBark.

## Roadmap

- Paragraphiables: keep a few versions of a paragraph and swap in the one that fits the job. Wordiables stay linked inside them.
- Suggest which words are worth linking.

<div align='center'>

## Technologies

<img src="https://img.shields.io/badge/Svelte-FF3E00?logo=svelte&logoColor=fff&style=flat-square" alt="Svelte Badge">
<img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=fff&style=flat-square" alt="TypeScript Badge">
<img src="https://img.shields.io/badge/D3.js-F9A03C?logo=d3dotjs&logoColor=fff&style=flat-square" alt="D3.js Badge">

</div>

<br>

<div align="center">

---

### Created by **Andrew Vallejo**

<sub> **04.26.22** -
Hi there! I am creating this application to make developing cover letters as easy as possible. Many would argue that it would take me more time to complete this application than it would simply `CMD+F` and search & replace each occurrence of that word. That may be true to an extent, but this is dependent on how careful you are at editing. The tedious repetition of this task throughout many cover letters increases the likelihood of having a human error; therefore, sending a cover letter with incorrect roles and company names is high. I hope this application instills confidence in job seekers when updating their Cover Letters and convinces the recruiter that the job seeker wrote this letter uniquely just for them!
</sub>

---

Follow me on [Linkedin](https://www.linkedin.com/in/andrewvallejo/)!

Or look at more of my work on [Github](https://www.github.com/andrewvallejo)

</div>

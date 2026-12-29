/* ============================================================
   CHAPTER I DATA — Reconstruction & the New South (1865–1877)
   Historical figures plus protagonist Elijah Mercer, a fictional
   composite USCT veteran. docs[] entries marked verbatim: true are
   exact quotations verified live by tools/check_sources.py ("[...]"
   marks an omitted passage); sourceUrl is linked in game & journal.
   ============================================================ */

const HEROES = {
  elijah: {
    id: "elijah",
    name: "Elijah Mercer",
    shortName: "ELIJAH MERCER",
    level: 5,
    hp: [220, 220],
    mp: [0, 300],
    role: "USCT Veteran (Fictional)",
    fictional: true,
    portrait: "assets/portrait-elijah.jpg",
    sprite: "assets/sprite-elijah.png"
  },
  charlotte: {
    id: "charlotte",
    name: "Charlotte Forten Grimké",
    shortName: "CHARLOTTE",
    level: 18,
    hp: [340, 340],
    mp: [380, 420],
    role: "Teacher & Writer · S.C. (1862–64)",
    portrait: "assets/portrait-charlotte.jpg",
    sprite: "assets/sprite-charlotte.png",
    video: "assets/videos/charlotte.mp4",
    videoKicker: "1864 SEA ISLANDS TESTIMONY · SHARED IN LOUISIANA, 1865"
  },
  sheridan: {
    id: "sheridan",
    name: "Gen. Philip Sheridan",
    shortName: "SHERIDAN",
    level: 32,
    hp: [640, 640],
    mp: [240, 280],
    role: "Union General · 5th District",
    portrait: "assets/portrait-sheridan.jpg",
    sprite: "assets/sprite-sheridan.png",
    video: "assets/videos/sheridan.mp4"
  },
  pinchback: {
    id: "pinchback",
    name: "P. B. S. Pinchback",
    shortName: "PINCHBACK",
    level: 28,
    hp: [510, 510],
    mp: [320, 320],
    role: "Orator & Legislator",
    portrait: "assets/portrait-pinchback.jpg",
    sprite: "assets/sprite-pinchback.png",
    video: "assets/videos/pinchback.mp4"
  }
};

const GRID_TILE = 32;
const GRID_COLS = 25;
const GRID_ROWS = 19;

const CHAPTER1 = {
  dispatches: {
    intro1865: {
      year: "1865",
      kicker: "THE LOUISIANA CHRONICLE (FICTIONAL NEWSPAPER) · 1865",
      headline: "13TH AMENDMENT RATIFIED — BUT WHAT DOES FREEDOM MEAN?",
      body: "Slavery is abolished across the United States. After President Lincoln's assassination, President Andrew Johnson's lenient Presidential Reconstruction restores former Confederate leaders to power — and Southern states pass restrictive Black Codes. You play Elijah Mercer, a fictional composite USCT veteran representing Black Union soldiers returning to Louisiana in 1865.",
      note: "Act I · Arriving at Freedmen's Schoolhouse (1865)",
      btn: "Step Off the Train →"
    },
    act1867: {
      year: "1867",
      kicker: "THE LOUISIANA CHRONICLE (FICTIONAL NEWSPAPER) · CONGRESSIONAL RECONSTRUCTION · 1867",
      headline: "CONGRESS OVERRIDES VETO: SOUTH DIVIDED INTO FIVE MILITARY DISTRICTS",
      body: "Outraged by Black Codes and violence against freed people, Radical Republicans in Congress pass the Civil Rights Act of 1866 and the Reconstruction Act of 1867 over President Johnson's vetoes. Gen. Philip Sheridan now commands the 5th Military District (Louisiana and Texas), while parish courthouses still display the legacy of 1865 Black Codes like St. Landry's pass ordinance.",
      note: "Act II · Arriving at St. Landry Courthouse Square (1867)",
      btn: "Enter Courthouse Square →"
    },
    act1868: {
      year: "1868–1872",
      kicker: "THE LOUISIANA CHRONICLE (FICTIONAL NEWSPAPER) · CONSTITUTIONAL REVOLUTION · 1868–1872",
      headline: "14TH & 15TH AMENDMENTS ENTER THE CONSTITUTION — NOW THEY MUST BE ENFORCED",
      body: "The 14th Amendment (ratified 1868) writes birthright citizenship and equal protection into the Constitution, and the 15th Amendment (ratified 1870) bars racial discrimination in voting. Black Louisianans vote and serve in the legislature — including P. B. S. Pinchback, a state legislator here (and later governor for 35 days in December 1872–January 1873) — while white supremacist violence escalates.",
      note: "Act III · Arriving at the Louisiana Statehouse Assembly (1868–1872)",
      btn: "Enter the Assembly Hall →"
    }
  },

  scenes: {
    school: {
      id: "school",
      title: "Freedmen's Schoolhouse",
      bg: "assets/scene-school.jpg",
      heroId: "elijah",
      dispatchId: "intro1865",
      nextScene: "courthouse",
      prevScene: null,
      spawn: { x: 400, y: 432 },
      spawnFromNext: { x: 400, y: 448 },
      nextLabel: "To Courthouse Square →",
      // 25 cols x 19 rows (32px tiles): '.' walkable, '#' blocked, '>' next scene, '<' prev scene
      grid: [
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "######.....####...#######",
        "######............#######",
        "######..##..##....#######",
        "######..##..##....#######",
        "######..##..##....#######",
        "######............#######",
        "###########..############",
        "###########>>############",
        "#########################",
        "#########################",
        "#########################"
      ]
    },
    courthouse: {
      id: "courthouse",
      title: "St. Landry Courthouse Square",
      bg: "assets/scene-courthouse.jpg",
      heroId: "elijah",
      dispatchId: "act1867",
      prevScene: "school",
      nextScene: "assembly",
      spawn: { x: 380, y: 486 },
      spawnFromPrev: { x: 256, y: 486 },
      spawnFromNext: { x: 560, y: 318 },
      prevLabel: "← Back to Schoolhouse",
      nextLabel: "To Statehouse Assembly →",
      overlays: [
        { src: "assets/fg-courthouse-flag.png", x: 503.47, y: 156.25, w: 76.39, h: 166.67, sortY: 325 }
      ],
      grid: [
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "################>>>######",
        "###############....######",
        "##############.....######",
        "############.......######",
        "##########.........######",
        "########...........######",
        "#######............######",
        "######.............######",
        "#####<.............######",
        "#####<.............######",
        "#########################",
        "#########################"
      ]
    },
    assembly: {
      id: "assembly",
      title: "Louisiana Statehouse Assembly",
      bg: "assets/scene-assembly.jpg",
      heroId: "elijah",
      dispatchId: "act1868",
      prevScene: "courthouse",
      nextScene: null,
      spawn: { x: 325, y: 455 },
      spawnFromPrev: { x: 565, y: 382 },
      prevLabel: "← Back to Courthouse",
      grid: [
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########################",
        "#########...#####..######",
        "########...........<<####",
        "#######............<<####",
        "######...##........######",
        "######...##........######",
        "########...........######",
        "##########.........######",
        "#########################",
        "#########################",
        "#########################"
      ]
    }
  },

  docs: [
    {
      id: "sharecrop-ledger",
      scene: "school",
      title: "Freedwoman's Labor Contract, Columbia, La. (Aug. 1, 1865)",
      x: 292, y: 298,
      verbatim: true,
      sourceUrl: "https://www.freedmen.umd.edu/Webber.htm",
      sourceLabel: "Freedmen and Southern Society Project, Univ. of Maryland",
      summary: "An actual Louisiana labor contract dated Aug. 1, 1865 (Columbia, Caldwell Parish; enclosed in a Sept. 20, 1865 report by Thomas J. Webber, published by UMD's Freedmen and Southern Society Project). It binds a freedwoman's labor for food, clothing, housing, and medical care 'of the same quality and quantity' as under slavery — showing why freedpeople demanded land and fair wages in 1865, before sharecropping spread widely across the South in 1866–1868. Brackets [...] mark omitted text.",
      quote: "For the services of the within-named freed woman of color, E. W. Reitzell binds himself to feed, clothe, house and furnish medical attention to her [...] The consideration paid on the part of the employer will be of the same quality and quantity as were furnished the employee while she was the SLAVE of the employer"
    },
    {
      id: "black-codes",
      scene: "courthouse",
      title: "St. Landry Parish Black Code (1865)",
      x: 295, y: 452,
      verbatim: true,
      sourceUrl: "https://college.cengage.com/history/us/resources/students/primary/blackcode.htm",
      sourceLabel: "Cengage US History Resource Center — Louisiana Black Code (1865)",
      summary: "Section 1 of an 1865 ordinance of the police jury of St. Landry Parish, Louisiana (reproduced by Cengage as 'Louisiana Black Code (1865)'). Requiring a written employer's permit just to move through the parish shows how 1865 Black Codes policed Black movement and labor — the oppressive legal regime still associated with parish courthouses when Congress imposed military Reconstruction in 1867.",
      quote: "No negro shall be allowed to pass within the limits of said parish without special permit in writing from his employer."
    },
    {
      id: "recon-act",
      scene: "assembly",
      title: "Reconstruction Act of March 2, 1867",
      x: 535, y: 404,
      verbatim: true,
      sourceUrl: "https://www.ruhr-uni-bochum.de/gna/Quellensammlung/05/05_reconstructionacts_1867.htm",
      sourceLabel: "Reconstruction Acts of 1867 text (Ruhr-Universität Bochum)",
      summary: "Passed over President Andrew Johnson's veto, the First Reconstruction Act divided ten former Confederate states into five military districts. It required new state constitutions framed by conventions of male citizens aged 21 and over 'of whatever race, color, or previous condition,' and ratification of the Fourteenth Amendment before a state could rejoin the Union. Brackets [...] mark omitted statutory text.",
      quote: "framed by a convention of delegates elected by the male citizens of said State, twenty-one years old and upward, of whatever race, color, or previous condition [...] when said State, by a vote of its legislature elected under said constitution, shall have adopted the amendment to the Constitution of the United States, proposed by the Thirty-ninth Congress, and known as article fourteen"
    }
  ],

  npcs: [
    {
      id: "school-visit",
      heroId: "charlotte",
      scene: "school",
      x: 478, y: 325,
      note: "Charlotte Forten Grimké (b. 1837, Philadelphia) taught freed children on St. Helena Island in South Carolina's Sea Islands from 1862 to May 1864 — not in Louisiana — and published her account as 'Life on the Sea Islands' (The Atlantic Monthly, May–June 1864). In this 1865 Louisiana classroom her published 1864 testimony and letters are being shared and read. Her 1864 essay recalled: 'I never before saw children so eager to learn.'",
      intro: [
        "Welcome, Sergeant Mercer. The testimony I am sharing with this Louisiana classroom today comes from my own school on St. Helena Island in South Carolina's Sea Islands, where I taught freed children from 1862 until May 1864 — and which I published in 'Life on the Sea Islands' in 1864.",
        "In my essay I wrote that I never before saw children so eager to learn. Yet schooling alone cannot secure freedom: here in Louisiana in 1865 freedpeople are signing labor contracts like the 1865 contract on that desk, and land of their own remains out of reach. Sharecropping will spread widely over the next few years — from 1866 into 1868 — on these uncertain foundations."
      ],
      question: "What threatens the promise of freedom most as Reconstruction begins?",
      choices: [
        {
          label: "Without land of their own, freed families face unfair contracts and crop-share debt.",
          reply: "Precisely, Elijah. In 1865 a freedwoman could sign a contract promising no more in food and clothing than she received as a slave. Without land, fair pay, and enforceable rights, freedom on paper becomes bondage to a contract.",
          insight: true
        },
        {
          label: "The 13th Amendment alone already guaranteed full equality and land.",
          reply: "Abolishing slavery was indispensable, but the 13th Amendment neither gave freed families land nor secured civil and voting rights. Public schools, fair contracts, and constitutional protection still had to be won and defended.",
          insight: false
        }
      ]
    },
    {
      id: "courthouse-briefing",
      heroId: "sheridan",
      scene: "courthouse",
      x: 535, y: 386,
      note: "Gen. Philip Sheridan commanded the 5th Military District (Louisiana and Texas) from 1867 to March 1869 under Congressional Reconstruction. The Reconstruction Act required new state constitutions drafted by Black and white male voters and ratification of the 14th Amendment before readmission — not permanent military rule.",
      intro: [
        "Good to see a fellow Union veteran, Sergeant Mercer. I command the 5th Military District — Louisiana and Texas — under Congress's Reconstruction Act of 1867. Have you seen St. Landry Parish's 1865 pass-permit ordinance?",
        "President Johnson's lenient plan let former Confederates return to office and pass Black Codes. Congress overrode his vetoes with the Civil Rights Act of 1866 and the Reconstruction Acts of 1867 to rebuild Southern state governments on equal citizenship."
      ],
      question: "Why did Radical Republicans place the former Confederate states (except Tennessee) under five military districts?",
      choices: [
        {
          label: "To register Black male voters and convene constitutional conventions for readmission.",
          reply: "Correct. Senator Charles Sumner called the federal government the 'custodian of freedom' in this struggle. Under the Act, male citizens of whatever race elect delegates to frame new constitutions, and each state must ratify the 14th Amendment before readmission — with federal military authority keeping order in the meantime.",
          insight: true
        },
        {
          label: "To station federal troops in Louisiana permanently as a colony.",
          reply: "That is not what the Reconstruction Acts established. They set up temporary military governments to register voters, protect rights, and oversee constitutional conventions — once a state ratified a new constitution and the 14th Amendment, it rejoined the Union. The real danger is the opposite: when federal protection is withdrawn too soon, white 'Redeemers' and the KKK unleash violence against Black citizens and their allies.",
          insight: false
        }
      ]
    },
    {
      id: "assembly-session",
      heroId: "pinchback",
      scene: "assembly",
      x: 426, y: 348,
      isFinale: true,
      note: "P. B. S. Pinchback helped draft Louisiana's 1868 constitution and served in the state legislature during Reconstruction (he later served as governor for 35 days, December 1872–January 1873 — the first African American governor of a U.S. state). By 1868–1872 the 14th and 15th Amendments are ratified; the fight now is enforcement against Black Codes, violence, and economic subordination.",
      intro: [
        "Welcome to the Louisiana Statehouse, Sergeant Mercer! With the 14th and 15th Amendments now part of the U.S. Constitution, Black Louisianans are voting and taking seats in this legislature to defend public schools and equal citizenship.",
        "But a constitutional amendment on paper is only as strong as the power willing to enforce it. The Black Codes, the debt trap on the land, and organized violence all challenge what we have won."
      ]
    }
  ],

  endings: [
    {
      id: "constitutional",
      choiceLabel: "Defend the Constitutional Revolution (Enforce the Ratified 14th & 15th Amendments)",
      headline: "THE CUSTODIAN OF FREEDOM: ENFORCING THE 14TH AND 15TH AMENDMENTS",
      dek: "Ratified in 1868 and 1870, birthright citizenship, equal protection, and voting rights now depend on whether the nation enforces them.",
      outcome: "Your chronicle prints Pinchback's assembly address alongside St. Landry Parish's 1865 pass-permit code, arguing that with the 14th and 15th Amendments already ratified, the unfinished battle is federal enforcement against Black Codes, Klan terror, and disfranchisement.",
      history: "The 13th, 14th, and 15th Amendments transformed the Constitution and enabled hundreds of Black Americans to hold public office. Even after federal Reconstruction collapsed in 1877 and Jim Crow laws spread, those amendments remained the legal foundation for the 20th-century Civil Rights Movement."
    },
    {
      id: "economic",
      choiceLabel: "Expose the Economic Battle (Land Reform, Schools & Debt Peonage)",
      headline: "FREEDOM ON PAPER, DEBT IN THE LEDGER: THE UNFINISHED PROMISE OF FREEDOM",
      dek: "Charlotte Forten Grimké's 1864 Sea Islands classroom testimony meets Louisiana's 1865 labor contracts and the sharecropping ledger.",
      outcome: "Your dispatch pairs Charlotte Forten Grimké's 1864 Sea Islands testimony with Louisiana's 1865 labor contract and your 1867–1869 sharecropping ledger, showing readers that political rights cannot stand alone without land, fair wages, and enforceable contracts.",
      history: "Because most confiscated land was returned to former owners, sharecropping and crop-lien credit spread across the South in 1866–1868 and dominated for generations — trapping Black and poor white farmers in chronic debt as cotton prices fell. Historian Eric Foner (Reconstruction: America's Unfinished Revolution, 1863–1877, 1988) analyzes this system as a new form of economic dependence even after formal emancipation."
    },
    {
      id: "compromise",
      choiceLabel: "Warn of Fragile Federal Will (What Happens When Northern Resolve Fades?)",
      headline: "REUNION AT A CROSSROADS: HOW LONG WILL THE NORTH DEFEND RECONSTRUCTION?",
      dek: "Sheridan's command of the 5th Military District ends in March 1869, while white 'Redeemer' violence and Northern fatigue mount.",
      outcome: "Your report captures the fragile balance of 1868–1872: the 14th and 15th Amendments are ratified and legislators like Pinchback serve in office, yet Sheridan leaves district command in March 1869 and white supremacist paramilitary campaigns intensify.",
      history: "Sheridan commanded the 5th Military District from 1867 until March 1869. White supremacist violence and political compromise eroded Reconstruction governments across the South, culminating in the disputed 1876 presidential election and the Compromise of 1877, which brought Rutherford B. Hayes to the presidency and ended federal military protection of Reconstruction."
    }
  ]
};

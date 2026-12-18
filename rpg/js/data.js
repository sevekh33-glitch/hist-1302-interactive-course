/* ============================================================
   CHAPTER I DATA — Reconstruction & the New South (1867–1872)
   Real historical figures with full 4x4 animated sprite sheets.
   ============================================================ */

const HEROES = {
  elijah: {
    id: "elijah",
    name: "Elijah Mercer",
    shortName: "ELIJAH MERCER",
    level: 5,
    hp: [220, 220],
    mp: [0, 300],
    role: "USCT Veteran",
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
    role: "Poet / Teacher",
    portrait: "assets/portrait-charlotte.jpg",
    sprite: "assets/sprite-charlotte.png",
    video: "assets/videos/charlotte.mp4"
  },
  sheridan: {
    id: "sheridan",
    name: "Gen. Philip Sheridan",
    shortName: "SHERIDAN",
    level: 32,
    hp: [640, 640],
    mp: [240, 280],
    role: "Union Commander",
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
    role: "Governor / Orator",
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
      kicker: "THE NEW ORLEANS TRIBUNE · SPECIAL EDITION · 1865",
      headline: "13TH AMENDMENT RATIFIED — BUT WHAT DOES FREEDOM MEAN?",
      body: "Slavery is abolished across the United States. After President Lincoln's assassination, President Andrew Johnson's lenient Presidential Reconstruction restores former Confederate leaders to power — and Southern states begin passing restrictive Black Codes. As USCT veteran Elijah Mercer, your train arrives in Louisiana.",
      note: "Act I · Arriving at Freedmen's Schoolhouse",
      btn: "Step Off the Train →"
    },
    act1867: {
      year: "1867",
      kicker: "THE LOUISIANA DISPATCH · CONGRESSIONAL RECONSTRUCTION · 1867",
      headline: "CONGRESS OVERRIDES VETO: SOUTH DIVIDED INTO FIVE MILITARY DISTRICTS",
      body: "Outraged by Southern Black Codes and violence against freed people, Radical Republicans in Congress pass the Civil Rights Act of 1866 and the Reconstruction Act of 1867 over Johnson's vetoes. Gen. Philip Sheridan now commands the 5th Military District from Louisiana.",
      note: "Act II · Arriving at St. Landry Courthouse Square",
      btn: "Enter Courthouse Square →"
    },
    act1868: {
      year: "1868–1872",
      kicker: "THE STATEHOUSE CHRONICLE · CONSTITUTIONAL REVOLUTION · 1868–1872",
      headline: "14TH & 15TH AMENDMENTS RESHAPE THE CONSTITUTION",
      body: "Birthright citizenship, equal protection of the laws, and Black male suffrage are written into the U.S. Constitution. Across the South, Black citizens vote in record numbers and elect statesmen like P. B. S. Pinchback to Louisiana's legislature.",
      note: "Act III · Arriving at the Louisiana Statehouse Assembly",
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
      title: "Freedmen's Bureau & Sharecropping Ledger (1867)",
      x: 292, y: 298,
      summary: "Shows how the Freedmen's Bureau built schools and reviewed labor contracts, while landless freed farmers risked falling into sharecropping debt.",
      quote: "Half the cotton crop owed to the landlord; seed, tools, and rations charged on store credit."
    },
    {
      id: "black-codes",
      scene: "courthouse",
      title: "St. Landry Parish Black Codes (1866)",
      x: 295, y: 452,
      summary: "Southern ordinances restricting freed people's movement, labor, and right to preach without written white approval.",
      quote: "No negro shall be allowed to pass within the limits of said parish without special permit in writing from his employer."
    },
    {
      id: "recon-act",
      scene: "assembly",
      title: "Reconstruction Act of 1867",
      x: 535, y: 404,
      summary: "Passed over President Johnson's veto: divided the former Confederacy into five military districts and required new state constitutions with Black male suffrage.",
      quote: "New Southern state constitutions must secure voting rights and ratify the 14th Amendment for readmission."
    }
  ],

  npcs: [
    {
      id: "school-visit",
      heroId: "charlotte",
      scene: "school",
      x: 478, y: 325,
      note: "Charlotte Forten Grimké & the Freedmen's Bureau opened schools across the South, though land redistribution was blocked and sharecropping spread.",
      intro: [
        "Welcome home, Sergeant Mercer! Knowledge and freedom are the light that will guide our path — forty students packed this classroom before sunrise.",
        "The Freedmen's Bureau opened schools and reviewed labor contracts, yet confiscated land was returned to former planters. Try inspecting the Sharecropping Ledger over by the desks to see what freed farmers face."
      ],
      question: "What threatens the promise of freedom most here in the parish?",
      choices: [
        {
          label: "Without land ownership, sharecropping traps freed families in debt.",
          reply: "Precisely, Elijah. When you hand over half your crop and borrow seed at 40% interest, economic survival becomes a daily battle.",
          insight: true
        },
        {
          label: "The 13th Amendment alone already guaranteed full equality.",
          reply: "Ending slavery was vital, yet parchment freedom requires public schools, fair contracts, and constitutional protection to endure.",
          insight: false
        }
      ]
    },
    {
      id: "courthouse-briefing",
      heroId: "sheridan",
      scene: "courthouse",
      x: 535, y: 386,
      note: "As commander of the 5th Military District (Louisiana & Texas), Gen. Philip Sheridan enforced the Reconstruction Act of 1867 over President Johnson's objections.",
      intro: [
        "Good to see a fellow Union veteran, Sergeant Mercer. Have you read the St. Landry Black Codes still pinned to that courthouse notice board?",
        "President Johnson's lenient plan let former Confederates back into office. Congress answered by overriding his vetoes with the Civil Rights Act of 1866 and the Reconstruction Act of 1867."
      ],
      question: "Why did Radical Republicans place the South under five military districts?",
      choices: [
        {
          label: "To register Black male voters and make federal law the 'custodian of freedom.'",
          reply: "Charles Sumner's exact words! New state conventions must guarantee voting rights and ratify the 14th Amendment before readmission.",
          insight: true
        },
        {
          label: "To keep federal troops stationed in Louisiana permanently.",
          reply: "No army stays forever, Elijah. That is the danger: the moment Northern political will fades and troops depart, white 'Redeemers' and the KKK will strike back.",
          insight: true
        }
      ]
    },
    {
      id: "assembly-session",
      heroId: "pinchback",
      scene: "assembly",
      x: 426, y: 348,
      isFinale: true,
      note: "P. B. S. Pinchback helped draft Louisiana's 1868 state constitution and became the first African American governor of a U.S. state (1872).",
      intro: [
        "Welcome to the Louisiana Statehouse, Sergeant Mercer! Justice and civil rights are not begged for — they are defended in every law and in every assembly!",
        "With the 14th and 15th Amendments, Black citizens sit right here drafting constitutions that protect public schools and equal citizenship."
      ]
    }
  ],

  endings: [
    {
      id: "constitutional",
      choiceLabel: "Defend the Constitutional Revolution (14th & 15th Amendments + Federal Enforcement)",
      headline: "THE CUSTODIAN OF FREEDOM: FEDERAL LAW CONFRONTS THE BLACK CODES",
      dek: "From Freedmen's classrooms to the Louisiana Statehouse, citizens demand equal protection under the Constitution.",
      outcome: "Your chronicle prints the St. Landry Black Codes alongside Pinchback's assembly address, rallying national support for the 14th Amendment's guarantee of birthright citizenship and equal protection.",
      history: "The 13th, 14th, and 15th Amendments transformed the Constitution and enabled hundreds of Black Americans to hold public office. Even after the Compromise of 1877 withdrew federal troops and ushered in Jim Crow, those amendments remained the legal foundation for the 20th-century Civil Rights Movement."
    },
    {
      id: "economic",
      choiceLabel: "Expose the Economic Battle (Land Reform, Schools & Sharecropping Debt)",
      headline: "FREEDOM ON PAPER, DEBT IN THE LEDGER: THE UNFINISHED PROMISE OF 1867",
      dek: "Charlotte Forten Grimké's classrooms flourish, yet landless farmers confront a new cycle of crop-share dependency.",
      outcome: "Your dispatch pairs classroom testimonies with the sharecropping ledger, showing readers that political rights and economic independence are inseparable.",
      history: "Because confiscated lands were largely returned to former owners, sharecropping dominated the postwar South for generations — trapping both Black and poor white farmers in chronic debt while cotton prices fell."
    },
    {
      id: "compromise",
      choiceLabel: "Warn of Fragile Federal Will (What Happens When Troops Withdraw?)",
      headline: "REUNION AT A CROSSROADS: HOW LONG WILL THE NORTH DEFEND RECONSTRUCTION?",
      dek: "Gen. Sheridan's 5th Military District holds the line — for now — against rising white 'Redeemer' resistance.",
      outcome: "Your report captures the razor-thin balance of 1867–1872: heroic constitutional progress colliding with violent white supremacist backlash and Northern fatigue.",
      history: "Your warning proved prophetic. Following the disputed election of 1876, the informal Compromise of 1877 handed Rutherford B. Hayes the presidency in exchange for withdrawing the last federal troops — ending Reconstruction."
    }
  ]
};

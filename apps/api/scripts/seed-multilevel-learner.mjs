import {
  PrismaClient,
  AppRole,
  UserStatus,
  CourseStatus,
  ProgramStatus,
  LessonType,
  LessonStatus,
  AssignmentStatus,
  LevelProgressStatus,
  ProgramEnrollmentStatus,
} from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const LEARNER_EMAIL = 'learner@veb.local';
const LEARNER_PASSWORD = 'Learner@123';
const PROGRAM_NAME = 'Multi-Level Demo';

async function ensurePublishedCourse(adminId, { code, title, lessonTitle }) {
  let course = await prisma.course.findUnique({ where: { code } });
  if (!course) {
    course = await prisma.course.create({
      data: {
        code,
        title,
        description: `${title} (local demo)`,
        status: CourseStatus.PUBLISHED,
        publishedAt: new Date(),
        createdById: adminId,
        estimatedMinutes: 15,
        modules: {
          create: {
            title: 'Module 1',
            sortOrder: 0,
            lessons: {
              create: {
                title: lessonTitle,
                type: LessonType.VIDEO,
                status: LessonStatus.PUBLISHED,
                sortOrder: 0,
                durationSeconds: 120,
              },
            },
          },
        },
      },
    });
  } else {
    course = await prisma.course.update({
      where: { id: course.id },
      data: {
        title,
        status: CourseStatus.PUBLISHED,
        publishedAt: course.publishedAt ?? new Date(),
        deletedAt: null,
      },
    });
    const moduleCount = await prisma.courseModule.count({
      where: { courseId: course.id, deletedAt: null },
    });
    if (moduleCount === 0) {
      await prisma.courseModule.create({
        data: {
          courseId: course.id,
          title: 'Module 1',
          sortOrder: 0,
          lessons: {
            create: {
              title: lessonTitle,
              type: LessonType.VIDEO,
              status: LessonStatus.PUBLISHED,
              sortOrder: 0,
              durationSeconds: 120,
            },
          },
        },
      });
    }
  }
  return course;
}

async function main() {
  const admin = await prisma.user.findFirst({
    where: { role: AppRole.SUPER_ADMIN, deletedAt: null },
  });
  if (!admin) throw new Error('No super admin found. Run prisma seed first.');

  const hr = await prisma.department.upsert({
    where: { code: 'HR' },
    update: {},
    create: { name: 'Human Resources', code: 'HR', description: 'People operations' },
  });

  const passwordHash = await bcrypt.hash(LEARNER_PASSWORD, 12);
  const learner = await prisma.user.upsert({
    where: { email: LEARNER_EMAIL },
    update: {
      passwordHash,
      firstName: 'Multi',
      lastName: 'Learner',
      role: AppRole.EMPLOYEE,
      status: UserStatus.ACTIVE,
      departmentId: hr.id,
      deletedAt: null,
      passwordChangedAt: new Date(),
    },
    create: {
      email: LEARNER_EMAIL,
      passwordHash,
      firstName: 'Multi',
      lastName: 'Learner',
      role: AppRole.EMPLOYEE,
      status: UserStatus.ACTIVE,
      departmentId: hr.id,
      employeeCode: 'LEARN-001',
      passwordChangedAt: new Date(),
    },
  });

  const courseDefs = [
    { code: 'DEMO-L1', title: 'Orientation Basics', lessonTitle: 'Welcome video' },
    { code: 'DEMO-L2', title: 'Compliance Essentials', lessonTitle: 'Policy overview' },
    { code: 'DEMO-L3', title: 'Customer Care', lessonTitle: 'Care standards' },
    { code: 'DEMO-L4', title: 'Systems Walkthrough', lessonTitle: 'Tools tour' },
  ];
  const courses = [];
  for (const def of courseDefs) {
    courses.push(await ensurePublishedCourse(admin.id, def));
  }

  let program = await prisma.learningProgram.findFirst({
    where: { name: PROGRAM_NAME, deletedAt: null },
    include: { levels: { include: { courses: true }, orderBy: { sortOrder: 'asc' } } },
  });

  if (!program) {
    program = await prisma.learningProgram.create({
      data: {
        name: PROGRAM_NAME,
        description: 'Local demo program with multiple levels for Learning UX testing.',
        status: ProgramStatus.PUBLISHED,
        publishedAt: new Date(),
        createdById: admin.id,
        levels: {
          create: [
            {
              title: 'Level 1 — Foundations',
              description: 'Orientation and core concepts.',
              sortOrder: 0,
              isFinal: false,
              courses: { create: { courseId: courses[0].id, sortOrder: 0, isRequired: true } },
            },
            {
              title: 'Level 2 — Compliance',
              description: 'Policies and standards.',
              sortOrder: 1,
              isFinal: false,
              courses: { create: { courseId: courses[1].id, sortOrder: 0, isRequired: true } },
            },
            {
              title: 'Level 3 — Service',
              description: 'Service workflows.',
              sortOrder: 2,
              isFinal: false,
              courses: { create: { courseId: courses[2].id, sortOrder: 0, isRequired: true } },
            },
            {
              title: 'Level 4 — Tools',
              description: 'Systems and tools.',
              sortOrder: 3,
              isFinal: false,
              courses: { create: { courseId: courses[3].id, sortOrder: 0, isRequired: true } },
            },
          ],
        },
      },
      include: { levels: { include: { courses: true }, orderBy: { sortOrder: 'asc' } } },
    });
  } else {
    program = await prisma.learningProgram.update({
      where: { id: program.id },
      data: {
        status: ProgramStatus.PUBLISHED,
        publishedAt: program.publishedAt ?? new Date(),
        deletedAt: null,
      },
      include: { levels: { include: { courses: true }, orderBy: { sortOrder: 'asc' } } },
    });

    // Ensure each level still has a course attached.
    for (let i = 0; i < program.levels.length; i += 1) {
      const level = program.levels[i];
      const course = courses[i] ?? courses[0];
      if (!level.courses.length) {
        await prisma.levelCourse.create({
          data: { levelId: level.id, courseId: course.id, sortOrder: 0, isRequired: true },
        });
      }
    }
    program = await prisma.learningProgram.findUniqueOrThrow({
      where: { id: program.id },
      include: { levels: { include: { courses: true }, orderBy: { sortOrder: 'asc' } } },
    });
  }

  let enrollment = await prisma.programEnrollment.findUnique({
    where: { programId_userId: { programId: program.id, userId: learner.id } },
  });
  if (enrollment?.deletedAt) {
    enrollment = await prisma.programEnrollment.update({
      where: { id: enrollment.id },
      data: {
        deletedAt: null,
        status: ProgramEnrollmentStatus.NOT_STARTED,
        completedAt: null,
      },
    });
  } else if (!enrollment) {
    enrollment = await prisma.programEnrollment.create({
      data: {
        programId: program.id,
        userId: learner.id,
        status: ProgramEnrollmentStatus.NOT_STARTED,
      },
    });
  }

  const firstLevel = program.levels[0];
  for (const level of program.levels) {
    await prisma.levelProgress.upsert({
      where: {
        enrollmentId_levelId: { enrollmentId: enrollment.id, levelId: level.id },
      },
      create: {
        enrollmentId: enrollment.id,
        levelId: level.id,
        status:
          level.id === firstLevel?.id
            ? LevelProgressStatus.AVAILABLE
            : LevelProgressStatus.LOCKED,
      },
      update: {},
    });

    for (const item of level.courses) {
      const current = await prisma.courseAssignment.findUnique({
        where: { courseId_userId: { courseId: item.courseId, userId: learner.id } },
      });
      if (!current) {
        await prisma.courseAssignment.create({
          data: {
            courseId: item.courseId,
            userId: learner.id,
            programEnrollmentId: enrollment.id,
            status: AssignmentStatus.NOT_STARTED,
          },
        });
      } else {
        await prisma.courseAssignment.update({
          where: { id: current.id },
          data: {
            deletedAt: null,
            programEnrollmentId: enrollment.id,
          },
        });
      }
    }
  }

  console.log('--- Multi-level learner ready ---');
  console.log(`Email:    ${LEARNER_EMAIL}`);
  console.log(`Password: ${LEARNER_PASSWORD}`);
  console.log(`Program:  ${program.name} (${program.levels.length} levels)`);
  console.log(`Login:    http://localhost:4200/login`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

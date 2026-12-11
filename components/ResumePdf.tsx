import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Link,
  StyleSheet,
} from "@react-pdf/renderer";
import type { MasterResume } from "@/lib/schema";

const styles = StyleSheet.create({
  page: {
    fontFamily: "Times-Roman",
    fontSize: 8.6,
    lineHeight: 1.24,
    paddingTop: 22,
    paddingBottom: 20,
    paddingHorizontal: 30,
    color: "#111111",
    backgroundColor: "#FFFFFF",
  },
  header: {
    alignItems: "center",
    marginBottom: 4,
  },
  name: {
    fontFamily: "Times-Bold",
    fontSize: 16.5,
    lineHeight: 1.15,
    letterSpacing: 0.6,
    marginBottom: 5,
    textTransform: "uppercase",
  },
  contactLine: {
    fontSize: 8.1,
    textAlign: "center",
    lineHeight: 1.35,
    color: "#111111",
  },
  link: {
    color: "#111111",
    textDecoration: "underline",
  },
  section: {
    marginTop: 5.5,
  },
  sectionHeading: {
    fontFamily: "Times-Bold",
    fontSize: 9.2,
    textTransform: "uppercase",
    borderBottomWidth: 0.75,
    borderBottomColor: "#111111",
    paddingBottom: 1.2,
    marginBottom: 3,
    letterSpacing: 0.3,
  },
  summaryText: {
    fontSize: 8.5,
    lineHeight: 1.25,
  },
  skillRow: {
    fontSize: 8.5,
    lineHeight: 1.25,
    marginBottom: 1,
  },
  bold: {
    fontFamily: "Times-Bold",
  },
  italic: {
    fontFamily: "Times-Italic",
  },
  entryBlock: {
    marginBottom: 4,
  },
  entryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  entryTitle: {
    fontFamily: "Times-Bold",
    fontSize: 8.8,
    flexShrink: 1,
    paddingRight: 8,
  },
  entryDate: {
    fontFamily: "Times-Italic",
    fontSize: 8.3,
    flexShrink: 0,
  },
  entrySubtitle: {
    fontFamily: "Times-Italic",
    fontSize: 8.2,
    marginTop: 0.5,
    marginBottom: 1.5,
    color: "#222222",
  },
  bulletRow: {
    flexDirection: "row",
    paddingLeft: 8,
    marginBottom: 1.2,
  },
  bulletMark: {
    width: 9,
    fontSize: 8.4,
  },
  bulletText: {
    flex: 1,
    fontSize: 8.4,
    lineHeight: 1.22,
  },
  certRow: {
    flexDirection: "row",
    paddingLeft: 8,
    marginBottom: 1,
  },
  certMark: {
    width: 9,
    fontSize: 7.5,
    paddingTop: 0.5,
  },
  certText: {
    flex: 1,
    fontSize: 8.3,
    lineHeight: 1.2,
  },
});

export interface ResumePdfProps {
  resume: MasterResume;
  maxBullets?: number;
}

function formatLinkHref(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("mailto:")) {
    return url;
  }
  return `https://${url}`;
}

export function ResumePdf({ resume, maxBullets = 14 }: ResumePdfProps) {
  const { basics, summary, skills, experience, projects, certifications, extracurriculars, education } = resume;

  // Enforce total bullet budget across experience and projects to keep 1-page fit
  let remainingBullets = maxBullets;

  const budgetedExperience = experience.map((exp) => {
    const allowed = Math.max(0, remainingBullets);
    const bullets = exp.bullets.slice(0, allowed);
    remainingBullets -= bullets.length;
    return { ...exp, bullets };
  });

  const budgetedProjects = projects
    .map((proj) => {
      const allowed = Math.max(0, remainingBullets);
      const bullets = proj.bullets.slice(0, allowed);
      remainingBullets -= bullets.length;
      return { ...proj, bullets };
    })
    .filter((proj) => proj.bullets.length > 0);

  const firstRowLinks = basics.links.slice(0, 2);
  const secondRowLinks = basics.links.slice(2);

  return (
    <Document title={`${basics.name} Resume`} author={basics.name}>
      <Page size="LETTER" style={styles.page} wrap={false}>
        {/* HEADER */}
        <View style={styles.header}>
          <Text style={styles.name}>{basics.name}</Text>
          <Text style={styles.contactLine}>
            {basics.location ? `${basics.location}  •  ` : ""}
            {`Phone: ${basics.phone}  •  Email: `}
            <Link src={`mailto:${basics.email}`} style={styles.link}>
              {basics.email}
            </Link>
            {firstRowLinks.map((lnk) => (
              <React.Fragment key={lnk.url + lnk.label}>
                {"  •  "}
                <Link src={formatLinkHref(lnk.url)} style={styles.link}>
                  {lnk.label}
                </Link>
              </React.Fragment>
            ))}
          </Text>
          {secondRowLinks.length > 0 && (
            <Text style={styles.contactLine}>
              {secondRowLinks.map((lnk, idx) => (
                <React.Fragment key={lnk.url + lnk.label}>
                  {idx === 0 ? "•  " : "  •  "}
                  <Link src={formatLinkHref(lnk.url)} style={styles.link}>
                    {lnk.label}
                  </Link>
                </React.Fragment>
              ))}
            </Text>
          )}
        </View>

        {/* SUMMARY */}
        {summary && (
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Summary</Text>
            <Text style={styles.summaryText}>{summary}</Text>
          </View>
        )}

        {/* SKILLS */}
        {skills.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Skills</Text>
            {skills.map((group) => (
              <Text key={group.category} style={styles.skillRow}>
                <Text style={styles.bold}>{group.category}: </Text>
                {group.items.join(", ")}
              </Text>
            ))}
          </View>
        )}

        {/* EXPERIENCE */}
        {budgetedExperience.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Experience</Text>
            {budgetedExperience.map((exp) => (
              <View key={exp.id} style={styles.entryBlock}>
                <View style={styles.entryHeader}>
                  <Text style={styles.entryTitle}>
                    {exp.role} — {exp.company}
                  </Text>
                  <Text style={styles.entryDate}>
                    {exp.startDate} – {exp.endDate}
                  </Text>
                </View>
                {exp.subtitle && <Text style={styles.entrySubtitle}>{exp.subtitle}</Text>}
                {exp.bullets.map((b) => (
                  <View key={b.id} style={styles.bulletRow}>
                    <Text style={styles.bulletMark}>•</Text>
                    <Text style={styles.bulletText}>{b.text}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}

        {/* PROJECTS */}
        {budgetedProjects.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Projects</Text>
            {budgetedProjects.map((proj) => (
              <View key={proj.id} style={styles.entryBlock}>
                <View style={styles.entryHeader}>
                  <Text style={styles.entryTitle}>
                    {proj.name}
                    {proj.url ? (
                      <>
                        {" | "}
                        <Link src={formatLinkHref(proj.url)} style={styles.link}>
                          [GitHub]
                        </Link>
                      </>
                    ) : null}
                  </Text>
                  {proj.date && <Text style={styles.entryDate}>{proj.date}</Text>}
                </View>
                {proj.tech.length > 0 && (
                  <Text style={styles.entrySubtitle}>{proj.tech.join(", ")}</Text>
                )}
                {proj.bullets.map((b) => (
                  <View key={b.id} style={styles.bulletRow}>
                    <Text style={styles.bulletMark}>•</Text>
                    <Text style={styles.bulletText}>{b.text}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}

        {/* CERTIFICATIONS */}
        {certifications.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Certifications</Text>
            {certifications.map((cert) => {
              const parts = [cert.name];
              if (cert.issuer) parts.push(cert.issuer);
              if (cert.date) {
                if (cert.issuer) {
                  parts.push(cert.date);
                } else {
                  parts[0] = `${cert.name} (${cert.date})`;
                }
              }
              return (
                <View key={cert.id} style={styles.certRow}>
                  <Text style={styles.bulletMark}>•</Text>
                  <Text style={styles.certText}>{parts.join(" | ")}</Text>
                </View>
              );
            })}
          </View>
        )}

        {/* ACHIEVEMENTS & AWARDS */}
        {extracurriculars.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Achievements &amp; Awards</Text>
            {extracurriculars.map((item) => (
              <View key={item.id} style={styles.bulletRow}>
                <Text style={styles.bulletMark}>•</Text>
                <Text style={styles.bulletText}>
                  <Text style={styles.bold}>{item.organization}</Text>
                  {item.description ? ` — ${item.description}` : ""}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* EDUCATION */}
        {education.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionHeading}>Education</Text>
            {education.map((edu) => (
              <View key={edu.id} style={styles.entryBlock}>
                <View style={styles.entryHeader}>
                  <Text style={styles.entryTitle}>{edu.degree}</Text>
                  <Text style={styles.entryDate}>
                    {edu.startDate} – {edu.endDate}
                  </Text>
                </View>
                <Text style={styles.entrySubtitle}>{edu.institution}</Text>
                {edu.gpa && (
                  <View style={styles.bulletRow}>
                    <Text style={styles.bulletMark}>•</Text>
                    <Text style={styles.bulletText}>CGPA: {edu.gpa}</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </Page>
    </Document>
  );
}

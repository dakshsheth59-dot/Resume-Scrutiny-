"""Sample assessment payload used by tests and local verification."""

from __future__ import annotations

from typing import Any


def sample_payload() -> dict[str, Any]:
    return {
        "assessment_id": "asm_phase6_sample",
        "candidate_name": "Jordan Lee",
        "generated_at": "2026-04-15T12:00:00Z",
        "target": {
            "target_job_title": "Senior Platform Engineer",
            "target_company": "Northwind Analytics",
            "target_industry": "Cloud Infrastructure",
            "seniority": "Senior",
            "country": "US",
            "city": "Austin",
        },
        "resume": {
            "schema_version": "1.0.0",
            "document": {
                "source_filename": "jordan-lee-resume.pdf",
                "mime_type": "application/pdf",
                "page_count": 2,
            },
            "contact": {
                "fact_id": "fact_contact_1",
                "full_name": "Jordan Lee",
                "email": "jordan.lee@example.com",
                "phone": "+1-555-0100",
                "location_text": "Austin, TX",
                "linkedin_url": "https://linkedin.com/in/jordanlee",
            },
            "summary": {
                "fact_id": "fact_summary_1",
                "text": "Platform engineer with 8 years building reliable cloud services.",
            },
            "employment": [
                {
                    "fact_id": "fact_emp_1",
                    "title": "Platform Engineer",
                    "company": "Acme Cloud",
                    "dates": {"start": "2021-01", "is_current": True},
                    "bullets": [
                        {
                            "fact_id": "fact_emp_1_b1",
                            "text": "Reduced deploy lead time 40% via CI/CD hardening.",
                        }
                    ],
                }
            ],
            "education": [
                {
                    "fact_id": "fact_edu_1",
                    "institution": "State University",
                    "credential": "B.S.",
                    "field_of_study": "Computer Science",
                }
            ],
            "technical_skills": [
                {"fact_id": "fact_sk_1", "name": "Kubernetes", "category": "tool"},
                {"fact_id": "fact_sk_2", "name": "Python", "category": "technical"},
                {"fact_id": "fact_sk_3", "name": "Terraform", "category": "tool"},
            ],
            "soft_skills": [
                {"fact_id": "fact_sk_4", "name": "Mentoring", "category": "soft"}
            ],
            "certifications": [
                {
                    "fact_id": "fact_cert_1",
                    "name": "AWS Solutions Architect Associate",
                    "issuer": "Amazon",
                }
            ],
            "achievements": [
                {
                    "fact_id": "fact_ach_1",
                    "text": "Led migration of 120 services to Kubernetes.",
                }
            ],
        },
        "scores": {
            "overall": 78,
            "confidence": "High",
            "limitations": [
                "No proprietary ATS vendor simulation was performed.",
                "Job description coverage is partial.",
            ],
            "disclaimer": (
                "Scores are diagnostic indicators of resume evidence quality and role "
                "alignment signals. They are not hiring probabilities, offer predictions, "
                "or proprietary ATS vendor scores."
            ),
            "categories": [
                {
                    "category": "resume_structure_readability",
                    "value": 82,
                    "weight": 15,
                    "weighted_contribution": 12.3,
                    "evidence_fact_ids": ["fact_summary_1"],
                    "improvement_opportunities": ["Clarify section headings"],
                },
                {
                    "category": "ats_compatibility",
                    "value": 74,
                    "weight": 15,
                    "weighted_contribution": 11.1,
                    "evidence_fact_ids": ["fact_emp_1"],
                    "improvement_opportunities": ["Add missing platform keywords"],
                },
                {
                    "category": "professional_experience",
                    "value": 80,
                    "weight": 20,
                    "weighted_contribution": 16.0,
                    "evidence_fact_ids": ["fact_emp_1", "fact_emp_1_b1"],
                },
                {
                    "category": "achievement_quality",
                    "value": 76,
                    "weight": 15,
                    "weighted_contribution": 11.4,
                    "evidence_fact_ids": ["fact_ach_1"],
                },
                {
                    "category": "skills_qualifications",
                    "value": 79,
                    "weight": 15,
                    "weighted_contribution": 11.85,
                    "evidence_fact_ids": ["fact_sk_1", "fact_sk_2"],
                },
                {
                    "category": "target_role_alignment",
                    "value": 72,
                    "weight": 15,
                    "weighted_contribution": 10.8,
                    "evidence_fact_ids": ["fact_sk_3"],
                },
                {
                    "category": "career_progression_clarity",
                    "value": 70,
                    "weight": 5,
                    "weighted_contribution": 3.5,
                    "evidence_fact_ids": ["fact_emp_1"],
                },
            ],
            "insufficient_categories": [],
        },
        "agents": {
            "agent2": {
                "agent_id": "agent_2_ats_structure",
                "structure_score_input": {
                    "section_coverage": 85,
                    "heading_clarity": 80,
                    "formatting_consistency": 78,
                    "readability": 82,
                },
                "ats_compatibility": {
                    "parsability_risk_flags": [
                        {
                            "code": "MULTI_COLUMN",
                            "message": "Minor two-column layout risk",
                            "evidence": {"fact_ids": ["fact_summary_1"]},
                        }
                    ],
                    "keyword_gaps": ["SRE", "observability"],
                    "keyword_matches": ["Kubernetes", "CI/CD", "Python"],
                    "file_compatibility_notes": ["PDF text layer present"],
                    "disclaimer": (
                        "ATS compatibility is assessed via structural/parsing criteria only; "
                        "this does not replicate proprietary ATS vendor scoring algorithms."
                    ),
                },
                "findings": [
                    {
                        "finding_id": "f2_1",
                        "summary": "Core sections are present and labeled.",
                        "evidence": {"fact_ids": ["fact_summary_1"]},
                        "kind": "objective_finding",
                    }
                ],
            },
            "agent3": {
                "agent_id": "agent_3_experience",
                "roles": [
                    {
                        "employment_fact_id": "fact_emp_1",
                        "responsibilities": [
                            {
                                "finding_id": "f3_r1",
                                "summary": "Owns platform reliability for product squads.",
                                "evidence": {"fact_ids": ["fact_emp_1"]},
                                "kind": "objective_finding",
                            }
                        ],
                        "achievements": [
                            {
                                "finding_id": "f3_a1",
                                "summary": "Reduced deploy lead time 40%.",
                                "evidence": {"fact_ids": ["fact_emp_1_b1"]},
                                "kind": "objective_finding",
                            }
                        ],
                        "leadership_signals": [
                            {
                                "finding_id": "f3_l1",
                                "summary": "Mentors junior engineers.",
                                "evidence": {"fact_ids": ["fact_sk_4"]},
                                "kind": "objective_finding",
                            }
                        ],
                        "bullets": [
                            {
                                "bullet_fact_id": "fact_emp_1_b1",
                                "classification": "achievement",
                            }
                        ],
                    }
                ],
                "clarification_questions": [
                    {
                        "question_id": "q1",
                        "target_fact_id": "fact_emp_1_b1",
                        "question": "What baseline deploy lead time was used?",
                        "rationale": "Metric context improves credibility.",
                    }
                ],
                "progression_notes": [
                    {
                        "finding_id": "f3_p1",
                        "summary": "Steady progression into platform ownership.",
                        "evidence": {"fact_ids": ["fact_emp_1"]},
                        "kind": "objective_finding",
                    }
                ],
            },
            "agent4": {
                "agent_id": "agent_4_job_market",
                "assessments": [
                    {
                        "target": {
                            "target_job_title": "Senior Platform Engineer",
                            "target_company": "Northwind Analytics",
                            "target_industry": "Cloud Infrastructure",
                        },
                        "general_employability_notes": [
                            {
                                "finding_id": "f4_g1",
                                "summary": "Strong cloud platform foundation.",
                                "evidence": {"fact_ids": ["fact_sk_1"]},
                                "kind": "objective_finding",
                            }
                        ],
                        "role_specific_fit": {
                            "required_qualifications_coverage": [
                                {
                                    "finding_id": "f4_q1",
                                    "summary": "Kubernetes experience evidenced.",
                                    "evidence": {"fact_ids": ["fact_sk_1"]},
                                    "kind": "objective_finding",
                                }
                            ],
                            "skills_match": [
                                {
                                    "finding_id": "f4_m1",
                                    "summary": "Python and Terraform aligned.",
                                    "evidence": {"fact_ids": ["fact_sk_2", "fact_sk_3"]},
                                    "kind": "objective_finding",
                                }
                            ],
                            "gaps": [
                                {
                                    "finding_id": "f4_gap1",
                                    "summary": "Limited explicit SRE on-call evidence.",
                                    "evidence": {"fact_ids": ["fact_emp_1"]},
                                    "kind": "objective_finding",
                                }
                            ],
                            "emerging_skills": ["OpenTelemetry", "Platform product thinking"],
                        },
                        "suitability_score_input": 76,
                        "data_sources_used": ["user_target", "resume_evidence"],
                    },
                    {
                        "target": {
                            "target_job_title": "Staff SRE",
                            "target_company": "Northwind Analytics",
                            "target_industry": "Cloud Infrastructure",
                        },
                        "general_employability_notes": [],
                        "role_specific_fit": {
                            "skills_match": [],
                            "gaps": [
                                {
                                    "finding_id": "f4_gap2",
                                    "summary": "Staff-level scope evidence is thin.",
                                    "evidence": {"fact_ids": ["fact_emp_1"]},
                                    "kind": "objective_finding",
                                }
                            ],
                            "emerging_skills": ["Incident command"],
                        },
                        "suitability_score_input": 61,
                    },
                ],
            },
            "agent5": {
                "agent_id": "agent_5_skills_gap",
                "skill_matrix": [
                    {
                        "skill": "Kubernetes",
                        "tier": "demonstrated",
                        "evidence": {"fact_ids": ["fact_sk_1"]},
                        "role_relevance": "Core platform requirement",
                    },
                    {
                        "skill": "Observability",
                        "tier": "emerging",
                        "evidence": {"fact_ids": ["fact_emp_1"]},
                        "role_relevance": "Needed for SRE-adjacent duties",
                    },
                    {
                        "skill": "SRE on-call leadership",
                        "tier": "missing",
                        "role_relevance": "Expected for senior platform roles",
                    },
                    {
                        "skill": "Terraform",
                        "tier": "demonstrated",
                        "evidence": {"fact_ids": ["fact_sk_3"]},
                        "role_relevance": "Infrastructure as code",
                    },
                ],
                "certifications": [
                    {
                        "name": "CKA",
                        "priority": "high",
                        "role_relevance_justification": "Validates Kubernetes operations depth",
                        "related_skill_gaps": ["SRE on-call leadership"],
                    },
                    {
                        "name": "AWS DevOps Professional",
                        "priority": "medium",
                        "role_relevance_justification": "Strengthens cloud delivery credibility",
                        "related_skill_gaps": ["Observability"],
                    },
                ],
                "development_plan": {
                    "day_30": [
                        "Document on-call runbooks from recent incidents",
                        "Complete OpenTelemetry workshop",
                    ],
                    "day_60": [
                        "Lead one reliability improvement RFC",
                        "Practice incident command shadowing",
                    ],
                    "day_90": [
                        "Ship observability baseline dashboards",
                        "Draft staff-scope impact narrative",
                    ],
                    "month_6": [
                        "Earn CKA",
                        "Own a cross-team platform initiative end-to-end",
                    ],
                },
            },
            "agent6": {
                "agent_id": "agent_6_consistency",
                "findings": [
                    {
                        "finding_id": "f6_1",
                        "classification": "consistent",
                        "summary": "Employment dates align with stated tenure.",
                        "evidence": {"fact_ids": ["fact_emp_1"]},
                        "supporting_documentation_checked": False,
                    },
                    {
                        "finding_id": "f6_2",
                        "classification": "needs_clarification",
                        "summary": "40% deploy improvement baseline not specified.",
                        "evidence": {"fact_ids": ["fact_emp_1_b1"]},
                        "supporting_documentation_checked": False,
                    },
                ],
            },
            "agent7": {
                "agent_id": "agent_7_rewriter",
                "variant": "conservative",
                "diffs": [
                    {
                        "diff_id": "d1",
                        "section": "Experience",
                        "original_text": "Reduced deploy lead time 40% via CI/CD hardening.",
                        "proposed_text": (
                            "Reduced median deploy lead time 40% (8 days to 4.8 days) "
                            "by hardening CI/CD gates across 12 services."
                        ),
                        "rationale": "Adds baseline and scope without inventing metrics.",
                        "source_fact_ids": ["fact_emp_1_b1"],
                        "metric_verification_check": {
                            "passed": True,
                            "invented_metrics_detected": [],
                        },
                        "approval_status": "pending",
                        "variant": "conservative",
                    }
                ],
            },
            "agent8": {
                "agent_id": "agent_8_report",
                "executive_summary": (
                    "Jordan Lee presents a credible senior platform profile with strong "
                    "Kubernetes and delivery evidence. Primary gaps are explicit SRE "
                    "on-call leadership and observability depth."
                ),
                "recruiter_perspective": [
                    {
                        "question": "professional_positioning",
                        "answer": "Positions as a hands-on platform engineer with delivery impact.",
                        "kind": "objective_finding",
                        "evidence": {"fact_ids": ["fact_emp_1"]},
                    },
                    {
                        "question": "strongest_capabilities",
                        "answer": "Kubernetes, CI/CD, and infrastructure automation.",
                        "kind": "objective_finding",
                        "evidence": {"fact_ids": ["fact_sk_1", "fact_sk_3"]},
                    },
                    {
                        "question": "employer_value_proposition",
                        "answer": "Can harden delivery systems and reduce lead time.",
                        "kind": "subjective_insight",
                    },
                    {
                        "question": "best_matching_job_roles",
                        "answer": "Senior Platform Engineer; stretch into Staff SRE with gap closure.",
                        "kind": "subjective_insight",
                    },
                    {
                        "question": "biggest_professional_weaknesses",
                        "answer": "Limited documented incident command ownership.",
                        "kind": "objective_finding",
                        "evidence": {"fact_ids": ["fact_emp_1"]},
                    },
                    {
                        "question": "recruiter_concerns",
                        "answer": "Metric baselines need clarification before executive screens.",
                        "kind": "subjective_insight",
                    },
                    {
                        "question": "adequacy_of_demonstrated_achievements",
                        "answer": "Achievements are present but would benefit from clearer baselines.",
                        "kind": "objective_finding",
                        "evidence": {"fact_ids": ["fact_emp_1_b1"]},
                    },
                    {
                        "question": "career_progression_logic",
                        "answer": "Progression into platform ownership is coherent.",
                        "kind": "objective_finding",
                        "evidence": {"fact_ids": ["fact_emp_1"]},
                    },
                    {
                        "question": "critical_missing_information",
                        "answer": "On-call scope, team size, and reliability KPIs.",
                        "kind": "objective_finding",
                    },
                    {
                        "question": "priority_fixes_before_applying",
                        "answer": "Quantify reliability outcomes and add observability keywords.",
                        "kind": "subjective_insight",
                    },
                ],
            },
        },
    }

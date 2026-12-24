package sbrprofile

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// The Node schema tests consume this same unsigned, synthetic proposal. These
// are generic v1 readiness results only, never authority to perform an action.
func TestBASReviewFixture(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join(repositoryRoot(t), "test/fixtures/sbr/bas-review-v1.json"))
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Manifest json.RawMessage `json:"manifest"`
		SHA256   string          `json:"manifest_sha256"`
	}
	if err := json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	baseline, err := ParseRegistrationManifest(fixture.Manifest)
	if err != nil {
		t.Fatal(err)
	}
	if baseline.SHA256 != fixture.SHA256 || len(baseline.Manifest.Services) != 2 {
		t.Fatal("unexpected synthetic AS + LDG registration")
	}

	check := func(t *testing.T, change func(*RegistrationManifest), pre, post string) {
		t.Helper()
		var m RegistrationManifest
		if err := json.Unmarshal(fixture.Manifest, &m); err != nil {
			t.Fatal(err)
		}
		if change != nil {
			change(&m)
		}
		candidate, err := json.Marshal(m)
		if err != nil {
			t.Fatal(err)
		}
		got, err := ParseRegistrationManifest(candidate)
		if err != nil {
			t.Fatal(err)
		}
		if (got.SHA256 == fixture.SHA256) != (change == nil) {
			t.Fatal("canonical registration digest did not track the change")
		}
		for phase, want := range map[string]string{"PRE_CONFORMANCE": pre, "POST_CONFORMANCE": post} {
			result, err := EvaluateReadiness(got.Manifest, testNow, phase)
			if err != nil || result.Code != want || result.Ready != (want == "READY_"+phase) {
				t.Fatalf("%s: got %+v, %v; want %s", phase, result, err, want)
			}
		}
	}

	const pre, post = "READY_PRE_CONFORMANCE", "READY_POST_CONFORMANCE"
	check(t, nil, pre, post)
	t.Run("LDG pending", func(t *testing.T) {
		check(t, func(m *RegistrationManifest) {
			m.Services[1].EnrolmentState = "SUBMITTED"
			m.Services[1].ConformanceState = "NOT_STARTED"
		}, pre, "SERVICE_ENROLMENT_NOT_APPROVED")
	})
	t.Run("LDG omitted", func(t *testing.T) {
		check(t, func(m *RegistrationManifest) { m.Services = m.Services[:1] }, pre, post)
	})
	t.Run("mixed releases", func(t *testing.T) {
		check(t, func(m *RegistrationManifest) {
			m.Services[1].ReleaseVersion = "synthetic.r2"
		}, pre, post)
	})
	t.Run("changed artefact", func(t *testing.T) {
		check(t, func(m *RegistrationManifest) {
			m.Services[1].ArtefactSHA256s[0] = strings.Repeat("b", 64)
		}, pre, post)
	})
	t.Run("stale review", func(t *testing.T) {
		check(t, func(m *RegistrationManifest) {
			m.Review.RevalidationDate = "2026-08-20"
		}, "REVIEW_REVALIDATION_EXPIRED", "REVIEW_REVALIDATION_EXPIRED")
	})
	t.Run("OSF in review", func(t *testing.T) {
		check(t, func(m *RegistrationManifest) {
			m.OSFAssessment.State = "IN_REVIEW"
			m.OSFAssessment.DecisionDate = nil
			m.OSFAssessment.RevalidationDate = nil
		}, "OSF_ASSESSMENT_NOT_APPROVED", "OSF_ASSESSMENT_NOT_APPROVED")
	})
}

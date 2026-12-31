import { useEffect, useState } from "react";

import { Dialog } from "../../ui/Dialog";
import { type Invitation, phonesAvailable } from "./api";
import type { PhoneHost } from "./host";

/** Offers phones as microphones while the service for them is running. */
export function InvitePhones({ host }: { host: PhoneHost }) {
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    phonesAvailable().then(setAvailable, () => undefined);
  }, []);

  if (!available) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Add phones
      </button>
      {open && (
        <InvitationDialog
          host={host}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function InvitationDialog({ host, onClose }: { host: PhoneHost; onClose: () => void }) {
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current = true;
    host.invite().then(
      (created) => {
        if (!current) return;
        setInvitation(created);
        setProblem(null);
        timer = setTimeout(() => {
          setInvitation(null);
          setProblem("The code has expired.");
        }, created.seconds * 1000);
      },
      () => {
        if (current) setProblem("The code could not be created.");
      },
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [host, attempt]);

  // Closing the dialog ends the invitation, so nobody can join later with a photo of it.
  useEffect(
    () => () => {
      host.withdraw();
    },
    [host],
  );

  return (
    <Dialog title="Use a phone as a microphone" onClose={onClose}>
      {invitation && (
        <>
          <img className="qr" src={invitation.qrCode} alt="Code to join with a phone" />
          <p>
            Connect the phone to the same Wi-Fi and scan the code. The phone warns about the
            connection, because this computer has no public certificate. Continue anyway, then allow
            the microphone.
          </p>
          <p className="url">{invitation.url}</p>
        </>
      )}
      {problem && (
        <>
          <p role="alert">{problem}</p>
          <button
            type="button"
            onClick={() => {
              setAttempt(attempt + 1);
            }}
          >
            New code
          </button>
        </>
      )}
      <div className="actions">
        <button type="button" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}

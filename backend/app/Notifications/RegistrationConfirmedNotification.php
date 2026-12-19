<?php

namespace App\Notifications;

use App\Models\Registration;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Queue\SerializesModels;

class RegistrationConfirmedNotification extends Notification implements ShouldQueue
{
    use Queueable, SerializesModels;

    protected $registration;

    protected $ticketToken;

    public function __construct(Registration $registration, string $ticketToken)
    {
        $this->registration = $registration;
        $this->ticketToken = $ticketToken;
    }

    public function via($notifiable): array
    {
        return ['mail'];
    }

    public function toMail($notifiable): MailMessage
    {
        $eventTitle = $this->registration->event->title ?? 'Event';

        return (new MailMessage)
            ->subject("Confirmation d'inscription : {$eventTitle}")
            ->greeting("Bonjour {$notifiable->name},")
            ->line("Votre inscription à l'événement '{$eventTitle}' a été confirmée avec succès.")
            ->line('Voici votre token de billet (QR Code) :')
            ->line("Token: {$this->ticketToken}")
            ->line("Merci de présenter ce code à l'entrée de l'événement.")
            ->salutation("L'équipe EventPass AI");
    }
}

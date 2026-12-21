"""Serializers for Accounts app."""
from django.contrib.auth.password_validation import validate_password
from django.utils import timezone
from rest_framework import exceptions, serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .email_verification import NOT_VERIFIED_MESSAGE, try_send_verification_email
from .models import User

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'role', 'is_active', 'date_joined', 'is_self_registered', 'email_verified']
        read_only_fields = ['id', 'date_joined', 'is_self_registered', 'email_verified']


AUDITED_USER_FIELDS = ('username', 'email', 'first_name', 'last_name', 'role', 'is_active', 'is_self_registered', 'email_verified')


def user_audit_snapshot(user) -> dict:
    """Whitelisted fields only: never the password hash."""
    return {f: getattr(user, f) for f in AUDITED_USER_FIELDS}


def active_admin_count(exclude_pk=None) -> int:
    from django.db.models import Q
    qs = User.objects.filter(is_active=True).filter(Q(role=User.Role.ADMIN) | Q(is_superuser=True))
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    return qs.count()


class AdminUserUpdateSerializer(serializers.ModelSerializer):
    """What an administrator may change on an existing account. Username and password are not editable here."""

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'role', 'is_active',
                  'is_self_registered', 'email_verified', 'date_joined', 'last_login']
        read_only_fields = ['id', 'username', 'date_joined', 'last_login']

    def validate_email(self, value):
        value = value.strip().lower()
        if value and User.objects.filter(email__iexact=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError('Another account already uses this email.')
        return value

    def validate_is_self_registered(self, value):
        if value:
            raise serializers.ValidationError('An account cannot be turned back into a self-registered one.')
        return value

    def validate(self, attrs):
        user = self.instance
        actor = self.context['request'].user
        if user.is_superuser and not actor.is_superuser:
            raise serializers.ValidationError('Only a superuser can change a superuser account.')

        new_role = attrs.get('role', user.role)
        new_active = attrs.get('is_active', user.is_active)
        role_changed = new_role != user.role
        deactivating = user.is_active and not new_active

        if user.pk == actor.pk and (role_changed or deactivating):
            raise serializers.ValidationError("You cannot change your own role or deactivate your own account.")
        if user.is_superuser and role_changed:
            raise serializers.ValidationError({'role': 'A superuser is always a Farm Administrator.'})

        was_admin = user.is_active and user.is_admin()
        still_admin = new_active and (new_role == User.Role.ADMIN or user.is_superuser)
        if was_admin and not still_admin and active_admin_count(exclude_pk=user.pk) == 0:
            raise serializers.ValidationError('This is the last active administrator and cannot be demoted or deactivated.')

        # Promoting a public sign-up to a staff role makes it a staff account.
        if role_changed and new_role in (User.Role.ADMIN, User.Role.RECORDER):
            attrs['is_self_registered'] = False
        return attrs


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Adds user details and role to the JWT login response."""
    def validate(self, attrs):
        data = super().validate(attrs)
        # Only after the password is proven correct do we say why sign-in is blocked.
        if self.user.is_self_registered and not self.user.email_verified:
            raise exceptions.PermissionDenied(detail={'detail': NOT_VERIFIED_MESSAGE, 'code': 'email_not_verified'})
        data['user'] = {
            'id': self.user.id,
            'username': self.user.username,
            'email': self.user.email,
            'name': f"{self.user.first_name} {self.user.last_name}".strip() or self.user.username,
            'role': self.user.role,
            'is_self_registered': self.user.is_self_registered,
            'email_verified': self.user.email_verified,
        }
        return data


class RegisterSerializer(serializers.ModelSerializer):
    """Admin-created account."""
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password', 'first_name', 'last_name', 'role']
        read_only_fields = ['id']

    def validate_email(self, value):
        value = value.strip().lower()
        if value and User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate(self, attrs):
        candidate = User(username=attrs.get('username', ''), email=attrs.get('email', ''),
                         first_name=attrs.get('first_name', ''), last_name=attrs.get('last_name', ''))
        try:
            validate_password(attrs['password'], user=candidate)
        except Exception as exc:
            raise serializers.ValidationError({'password': list(getattr(exc, 'messages', [str(exc)]))})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data, email_verified=True)  # an administrator vouches for accounts they create
        user.set_password(password)
        user.save()
        return user


# Bump this when the Terms or Privacy Policy text changes materially.
TERMS_VERSION = '2026-12'


class PublicRegisterSerializer(serializers.ModelSerializer):
    """Open sign-up for Viewers and Buyers. Staff roles can never be requested here."""
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    role = serializers.ChoiceField(choices=[User.Role.VIEWER, User.Role.BUYER])
    email = serializers.EmailField(required=True)
    first_name = serializers.CharField(required=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    accept_terms = serializers.BooleanField(write_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password', 'first_name', 'last_name', 'role', 'accept_terms']
        read_only_fields = ['id']

    def validate_accept_terms(self, value):
        if value is not True:
            raise serializers.ValidationError('You must accept the Terms & Conditions and Privacy Policy.')
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate(self, attrs):
        candidate = User(
            username=attrs.get('username', ''),
            email=attrs.get('email', ''),
            first_name=attrs.get('first_name', ''),
            last_name=attrs.get('last_name', ''),
        )
        try:
            validate_password(attrs['password'], user=candidate)
        except Exception as exc:  # DjangoValidationError -> DRF field error
            messages = getattr(exc, 'messages', [str(exc)])
            raise serializers.ValidationError({'password': list(messages)})
        return attrs

    def create(self, validated_data):
        validated_data.pop('accept_terms', None)
        password = validated_data.pop('password')
        user = User(
            **validated_data,
            is_self_registered=True,
            terms_accepted_at=timezone.now(),
            terms_version=TERMS_VERSION,
        )
        user.set_password(password)
        user.save()
        try_send_verification_email(user)
        return user
